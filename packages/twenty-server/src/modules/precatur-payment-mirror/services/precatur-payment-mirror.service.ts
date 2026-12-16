import { Injectable, Logger } from '@nestjs/common';

import { isNonEmptyString } from '@sniptt/guards';
import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import { WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import {
  buildPrecaturActor,
  buildPrecaturActorAuthContext,
  type PrecaturActorMember,
} from 'src/modules/precatur-actor/utils/build-precatur-actor.util';
import { getPrecaturActiveFieldNames } from 'src/modules/precatur-deal-summary/utils/get-precatur-active-field-names.util';
import {
  PRECATUR_PAYMENT_MIRROR_DEAL_OBJECT_NAME,
  PRECATUR_PAYMENT_MIRROR_FIELDS,
  PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD,
  PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME,
  type PrecaturPaymentMirrorField,
} from 'src/modules/precatur-payment-mirror/constants/precatur-payment-mirror.constants';
import { getPrecaturPaidPaymentDealUpdate } from 'src/modules/precatur-payment-mirror/utils/get-precatur-paid-payment-deal-update.util';
import { getPrecaturPaidReconcileUpdates } from 'src/modules/precatur-payment-mirror/utils/get-precatur-paid-reconcile-updates.util';
import { getPrecaturPaymentMirrorUpdate } from 'src/modules/precatur-payment-mirror/utils/get-precatur-payment-mirror-update.util';
import {
  getPrecaturPaymentMirrorFieldsFor,
  isPrecaturPaymentMirrored,
  isPrecaturPaymentPaid,
} from 'src/modules/precatur-payment-mirror/utils/is-precatur-payment-mirrored.util';

type RecordValues = Record<string, unknown> & { id: string };

// O que disparou a cópia: negócios que mudaram (todos os pagamentos deles) ou
// pagamentos que nasceram / foram ligados a um negócio
export type PrecaturPaymentMirrorTarget = {
  dealIds?: string[];
  paymentIds?: string[];
};

// Recopia nos pagamentos ao cedente os campos espelhados do negócio ligado.
// Só grava o que mudou, em nome de quem mexeu no negócio (o histórico do
// pagamento mostra a pessoa).
@Injectable()
export class PrecaturPaymentMirrorService {
  private readonly logger = new Logger(PrecaturPaymentMirrorService.name);

  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
  ) {}

  // Campos espelhados, só quando TODOS existem (ativos) no Pagamento e na
  // Negociação deste workspace. Faltando algum (código no ar antes do script
  // de campos e da carga inicial, ou workspace sem o recurso, como Salvador):
  // o espelho não faz nada, sem erro. Valor e Valor de aquisição já existiam
  // nos dois objetos: sem esta conferência o espelho apagaria valores antes da
  // carga inicial.
  async getAvailableMirrorFields(
    workspaceId: string,
  ): Promise<PrecaturPaymentMirrorField[]> {
    const activeFieldNames = await getPrecaturActiveFieldNames(
      this.flatEntityMapsCacheService,
      workspaceId,
      [
        PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME,
        PRECATUR_PAYMENT_MIRROR_DEAL_OBJECT_NAME,
      ],
    );
    const paymentFields =
      activeFieldNames[PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME];
    const dealFields =
      activeFieldNames[PRECATUR_PAYMENT_MIRROR_DEAL_OBJECT_NAME];

    const allAvailable = PRECATUR_PAYMENT_MIRROR_FIELDS.every(
      ({ dealField, paymentField }) =>
        paymentFields.has(paymentField) && dealFields.has(dealField),
    );

    return allAvailable ? [...PRECATUR_PAYMENT_MIRROR_FIELDS] : [];
  }

  async sync(
    workspaceId: string,
    targetsByActor: Map<string | undefined, PrecaturPaymentMirrorTarget>,
  ) {
    // Um grupo por pessoa: cada gravação leva o autor certo
    for (const [actorMemberId, target] of targetsByActor) {
      await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        () => this.syncAs(workspaceId, target, actorMemberId),
        buildPrecaturActorAuthContext(workspaceId, actorMemberId),
      );
    }
  }

  private async syncAs(
    workspaceId: string,
    { dealIds = [], paymentIds = [] }: PrecaturPaymentMirrorTarget,
    actorMemberId: string | undefined,
  ) {
    if (dealIds.length === 0 && paymentIds.length === 0) {
      return;
    }

    const mirrorFields = await this.getAvailableMirrorFields(workspaceId);

    if (mirrorFields.length === 0) {
      return;
    }

    const paymentRepository =
      await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
        workspaceId,
        PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME,
        { shouldBypassPermissionChecks: true },
      );
    const dealRepository =
      await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
        workspaceId,
        PRECATUR_PAYMENT_MIRROR_DEAL_OBJECT_NAME,
        { shouldBypassPermissionChecks: true },
      );

    // Sem "select": moeda é campo composto e o ORM não aceita o nome do campo
    // na lista de colunas
    const payments = [
      ...(dealIds.length > 0
        ? await paymentRepository.find({
            where: {
              [PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD]: In(dealIds),
            },
          })
        : []),
      ...(paymentIds.length > 0
        ? await paymentRepository.find({ where: { id: In(paymentIds) } })
        : []),
    ];
    const mirroredPayments = [
      ...new Map(
        payments
          .filter(isPrecaturPaymentMirrored)
          .map((payment) => [payment.id, payment]),
      ).values(),
    ];

    if (mirroredPayments.length === 0) {
      return;
    }

    const linkedDealIds = [
      ...new Set(
        mirroredPayments
          .map((payment) => payment[PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD])
          .filter(isNonEmptyString),
      ),
    ];
    const deals = await dealRepository.find({
      where: { id: In(linkedDealIds) },
    });
    const dealById = new Map(deals.map((deal) => [deal.id, deal]));

    const actor = buildPrecaturActor(
      await this.findMember(workspaceId, actorMemberId),
    );

    for (const payment of mirroredPayments) {
      const deal = dealById.get(
        payment[PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD] as string,
      );

      // Negócio apagado (na lixeira): o pagamento guarda o último valor
      if (!isDefined(deal)) {
        continue;
      }

      const update = getPrecaturPaymentMirrorUpdate(
        payment,
        deal,
        getPrecaturPaymentMirrorFieldsFor(payment, mirrorFields),
      );

      if (Object.keys(update).length === 0) {
        continue;
      }

      // Um pagamento com problema não impede os outros do lote
      try {
        await paymentRepository.update(
          { id: payment.id },
          { ...update, updatedBy: actor },
        );
      } catch (error) {
        this.logger.error(
          `Payment mirror: payment ${payment.id} not updated (${error instanceof Error ? error.message : String(error)})`,
        );
      }
    }
  }

  // Financeiro corrigiu Valor / Valor de aquisição de um pagamento ao cedente
  // pago: o negócio recebe o mesmo valor (gravado pelo repositório, por isso
  // a trava do negócio não barra; o espelho não volta, porque o pago está
  // congelado)
  async copyPaidValuesToDeal(
    workspaceId: string,
    changes: {
      before: RecordValues | undefined;
      after: RecordValues;
      actorMemberId: string | undefined;
    }[],
  ) {
    for (const { before, after, actorMemberId } of changes) {
      const dealId = after[PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD];

      if (!isNonEmptyString(dealId)) {
        continue;
      }

      await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        async () => {
          if ((await this.getAvailableMirrorFields(workspaceId)).length === 0) {
            return;
          }

          const dealRepository =
            await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
              workspaceId,
              PRECATUR_PAYMENT_MIRROR_DEAL_OBJECT_NAME,
              { shouldBypassPermissionChecks: true },
            );
          const deal = await dealRepository.findOne({ where: { id: dealId } });

          if (!isDefined(deal)) {
            return;
          }

          const update = getPrecaturPaidPaymentDealUpdate(before, after, deal);

          if (Object.keys(update).length === 0) {
            return;
          }

          const actor = buildPrecaturActor(
            await this.findMember(workspaceId, actorMemberId),
          );

          try {
            await dealRepository.update(
              { id: dealId },
              { ...update, updatedBy: actor },
            );
          } catch (error) {
            this.logger.error(
              `Payment mirror: deal ${dealId} not updated from paid payment (${error instanceof Error ? error.message : String(error)})`,
            );
          }
        },
        buildPrecaturActorAuthContext(workspaceId, actorMemberId),
      );
    }
  }

  // Pagamento ao cedente que PASSOU a ser pago e ligado a um negócio (marcado
  // como pago, criado já pago, ligado já pago, restaurado): negócio e
  // pagamento são acertados nos campos que congelam, porque dali em diante
  // um não acompanha mais o outro sozinho. Ver getPrecaturPaidReconcileUpdates.
  async reconcileEnteringPaid(
    workspaceId: string,
    items: {
      paymentId: string;
      preferDeal: boolean;
      skipPaymentFields: string[];
      actorMemberId: string | undefined;
    }[],
  ) {
    for (const item of items) {
      await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        async () => {
          if ((await this.getAvailableMirrorFields(workspaceId)).length === 0) {
            return;
          }

          const paymentRepository =
            await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
              workspaceId,
              PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME,
              { shouldBypassPermissionChecks: true },
            );
          const dealRepository =
            await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
              workspaceId,
              PRECATUR_PAYMENT_MIRROR_DEAL_OBJECT_NAME,
              { shouldBypassPermissionChecks: true },
            );
          const payment = await paymentRepository.findOne({
            where: { id: item.paymentId },
          });

          if (
            !isDefined(payment) ||
            !isPrecaturPaymentMirrored(payment) ||
            !isPrecaturPaymentPaid(payment)
          ) {
            return;
          }

          const dealId = payment[PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD];
          const deal = isNonEmptyString(dealId)
            ? await dealRepository.findOne({ where: { id: dealId } })
            : null;

          if (!isDefined(deal)) {
            return;
          }

          const { paymentUpdate, dealUpdate } = getPrecaturPaidReconcileUpdates(
            payment,
            deal,
            {
              preferDeal: item.preferDeal,
              skipPaymentFields: item.skipPaymentFields,
            },
          );
          const actor = buildPrecaturActor(
            await this.findMember(workspaceId, item.actorMemberId),
          );

          try {
            if (Object.keys(paymentUpdate).length > 0) {
              await paymentRepository.update(
                { id: payment.id },
                { ...paymentUpdate, updatedBy: actor },
              );
            }
            if (Object.keys(dealUpdate).length > 0) {
              await dealRepository.update(
                { id: deal.id },
                { ...dealUpdate, updatedBy: actor },
              );
            }
          } catch (error) {
            this.logger.error(
              `Payment mirror: paid payment ${payment.id} not reconciled (${error instanceof Error ? error.message : String(error)})`,
            );
          }
        },
        buildPrecaturActorAuthContext(workspaceId, item.actorMemberId),
      );
    }
  }

  private async findMember(
    workspaceId: string,
    memberId: string | undefined,
  ): Promise<PrecaturActorMember | null> {
    if (!isDefined(memberId)) {
      return null;
    }

    try {
      const memberRepository =
        await this.globalWorkspaceOrmManager.getRepository<PrecaturActorMember>(
          workspaceId,
          'workspaceMember',
          { shouldBypassPermissionChecks: true },
        );

      return (
        (await memberRepository.findOne({ where: { id: memberId } })) ?? null
      );
    } catch (error) {
      this.logger.warn(
        `Payment mirror: author not found (${error instanceof Error ? error.message : String(error)})`,
      );

      return null;
    }
  }
}
