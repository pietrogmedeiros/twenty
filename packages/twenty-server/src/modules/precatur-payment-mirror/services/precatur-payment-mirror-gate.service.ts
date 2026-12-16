import { Injectable } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { getPrecaturDealSummaryUpdate } from 'src/modules/precatur-deal-summary/utils/get-precatur-deal-summary-update.util';
import {
  PRECATUR_PAYMENT_MIRROR_DEAL_OBJECT_NAME,
  PRECATUR_PAYMENT_MIRROR_FROZEN_FIELDS,
  PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD,
  PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME,
} from 'src/modules/precatur-payment-mirror/constants/precatur-payment-mirror.constants';
import { PrecaturPaymentMirrorService } from 'src/modules/precatur-payment-mirror/services/precatur-payment-mirror.service';
import { getPrecaturPaymentMirrorWrittenField } from 'src/modules/precatur-payment-mirror/utils/get-precatur-payment-mirror-written-field.util';
import {
  isPrecaturPaymentMirrored,
  isPrecaturPaymentPaid,
} from 'src/modules/precatur-payment-mirror/utils/is-precatur-payment-mirrored.util';

type RecordValues = Record<string, unknown> & { id: string };

// Os campos espelhados só mudam pelo negócio: o sistema recopia. Pessoas
// (tela ou API com login) e "application" (workflows, agentes de IA) não
// gravam. A chave de API passa: é por ela que o script de carga inicial
// preenche os pagamentos que já existiam.
const AUTH_TYPES_ALLOWED_TO_WRITE: WorkspaceAuthContext['type'][] = [
  'apiKey',
  'system',
];

const buildLockedError = (fieldName: string) =>
  new CommonQueryRunnerException(
    `Field ${fieldName} is copied from the deal`,
    CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
    {
      userFriendlyMessage: msg`Este campo vem da Negociação e é atualizado sozinho. Para corrigir, altere a negociação.`,
    },
  );

@Injectable()
export class PrecaturPaymentMirrorGateService {
  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly precaturPaymentMirrorService: PrecaturPaymentMirrorService,
  ) {}

  // Travas só com o espelho ligado (todos os campos no workspace): sem ele,
  // ninguém mais preencheria esses campos
  private async isMirrorActive(authContext: WorkspaceAuthContext) {
    return (
      (
        await this.precaturPaymentMirrorService.getAvailableMirrorFields(
          authContext.workspace.id,
        )
      ).length > 0
    );
  }

  // Upsert (importação de planilha com coluna id, ou createOne com upsert):
  // o registro que já existe é conferido como numa edição, contra o pagamento
  // como está; os novos, como criação
  async validateCreate(
    authContext: WorkspaceAuthContext,
    records: Record<string, unknown>[],
    upsert = false,
  ) {
    if (
      AUTH_TYPES_ALLOWED_TO_WRITE.includes(authContext.type) ||
      !(await this.isMirrorActive(authContext))
    ) {
      return;
    }

    const upsertIds = upsert
      ? records
          .map((record) => record?.id)
          .filter((id): id is string => typeof id === 'string' && id !== '')
      : [];
    const existingById = new Map(
      (upsertIds.length > 0
        ? await this.findPayments(authContext, upsertIds)
        : []
      ).map((payment) => [payment.id, payment]),
    );

    for (const record of records) {
      const current =
        typeof record?.id === 'string'
          ? (existingById.get(record.id) ?? null)
          : null;
      const lockedField = getPrecaturPaymentMirrorWrittenField(
        record ?? {},
        current,
      );

      if (isDefined(lockedField)) {
        throw buildLockedError(lockedField.paymentField);
      }
    }
  }

  // recordIds nulo = gravação em massa por filtro (não por id): só é recusada
  // quando toca um campo espelhado
  async validateUpdate(
    authContext: WorkspaceAuthContext,
    recordIds: string[] | null,
    data: Record<string, unknown>,
  ) {
    if (
      AUTH_TYPES_ALLOWED_TO_WRITE.includes(authContext.type) ||
      !(await this.isMirrorActive(authContext))
    ) {
      return;
    }

    // Sem nenhum campo espelhado na gravação: nada a conferir (a edição comum
    // não paga a leitura do pagamento)
    const lockedWithoutRecord = getPrecaturPaymentMirrorWrittenField(data, {
      negociacaoId: 'any',
      tipo: null,
      status: null,
    });

    if (!isDefined(lockedWithoutRecord)) {
      return;
    }

    if (!isDefined(recordIds)) {
      throw buildLockedError(lockedWithoutRecord.paymentField);
    }

    const payments =
      await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        async () => {
          const paymentRepository =
            await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
              authContext.workspace.id,
              PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME,
              { shouldBypassPermissionChecks: true },
            );

          return paymentRepository.find({ where: { id: In(recordIds) } });
        },
        authContext,
      );

    for (const payment of payments) {
      const lockedField = getPrecaturPaymentMirrorWrittenField(data, payment);

      if (isDefined(lockedField)) {
        throw buildLockedError(lockedField.paymentField);
      }
    }
  }

  // Negócio com pagamento ao cedente já PAGO: Valor Cedente, Valor
  // Desembolso e Dados Bancários ficam travados para as pessoas; a correção é
  // no pagamento e volta sozinha para o negócio. Regravar o mesmo valor passa.
  // recordIds nulo (gravação em massa por filtro) com um desses campos: recusa.
  async validateDealUpdate(
    authContext: WorkspaceAuthContext,
    recordIds: string[] | null,
    data: Record<string, unknown>,
  ) {
    if (
      AUTH_TYPES_ALLOWED_TO_WRITE.includes(authContext.type) ||
      !(await this.isMirrorActive(authContext))
    ) {
      return;
    }

    const written = PRECATUR_PAYMENT_MIRROR_FROZEN_FIELDS.find(
      ({ dealField }) =>
        Object.prototype.hasOwnProperty.call(data ?? {}, dealField),
    );

    if (!isDefined(written)) {
      return;
    }

    const lockedError = new CommonQueryRunnerException(
      `Deal ${written.dealField} is locked: payment to assignor is paid`,
      CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
      {
        userFriendlyMessage: msg`O Valor Cedente, o Valor Desembolso e os Dados Bancários ficam travados depois que o pagamento ao cedente é pago. Para corrigir, peça ao Financeiro para ajustar direto no pagamento.`,
      },
    );

    if (!isDefined(recordIds)) {
      throw lockedError;
    }

    const payments =
      await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        async () => {
          const paymentRepository =
            await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
              authContext.workspace.id,
              PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME,
              { shouldBypassPermissionChecks: true },
            );

          return paymentRepository.find({
            where: {
              [PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD]: In(recordIds),
            },
          });
        },
        authContext,
      );

    const lockedDealIds = new Set(
      payments
        .filter(
          (payment) =>
            isPrecaturPaymentMirrored(payment) &&
            isPrecaturPaymentPaid(payment),
        )
        .map((payment) => payment[PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD]),
    );

    if (lockedDealIds.size === 0) {
      return;
    }

    // Regravar o mesmo valor (a tela às vezes manda) não é mudança
    const writtenFields = PRECATUR_PAYMENT_MIRROR_FROZEN_FIELDS.filter(
      ({ dealField }) =>
        Object.prototype.hasOwnProperty.call(data ?? {}, dealField),
    ).map(({ dealField, kind }) => ({
      analysisField: dealField,
      dealField,
      kind,
    }));
    const deals =
      await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        async () => {
          const dealRepository =
            await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
              authContext.workspace.id,
              PRECATUR_PAYMENT_MIRROR_DEAL_OBJECT_NAME,
              { shouldBypassPermissionChecks: true },
            );

          return dealRepository.find({
            where: { id: In([...lockedDealIds] as string[]) },
          });
        },
        authContext,
      );

    if (
      deals.some(
        (deal) =>
          Object.keys(getPrecaturDealSummaryUpdate(deal, data, writtenFields))
            .length > 0,
      )
    ) {
      throw lockedError;
    }
  }

  private async findPayments(
    authContext: WorkspaceAuthContext,
    recordIds: string[],
  ): Promise<RecordValues[]> {
    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const paymentRepository =
          await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
            authContext.workspace.id,
            PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME,
            { shouldBypassPermissionChecks: true },
          );

        return paymentRepository.find({ where: { id: In(recordIds) } });
      },
      authContext,
    );
  }
}
