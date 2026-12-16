import { Injectable, Logger } from '@nestjs/common';

import {
  type ObjectRecordCreateEvent,
  type ObjectRecordUpdateEvent,
} from 'twenty-shared/database-events';

import { OnDatabaseBatchEvent } from 'src/engine/api/graphql/graphql-query-runner/decorators/on-database-batch-event.decorator';
import { DatabaseEventAction } from 'src/engine/api/graphql/graphql-query-runner/enums/database-event-action';
import { type WorkspaceEventBatch } from 'src/engine/workspace-event-emitter/types/workspace-event-batch.type';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';
import {
  PRECATUR_PAYMENT_MIRROR_DEAL_FIELD_NAMES,
  PRECATUR_PAYMENT_MIRROR_DEAL_OBJECT_NAME,
  PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD,
  PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME,
  PRECATUR_PAYMENT_MIRROR_PAYMENT_STATUS_FIELD,
  PRECATUR_PAYMENT_MIRROR_PAYMENT_TYPE_FIELD,
} from 'src/modules/precatur-payment-mirror/constants/precatur-payment-mirror.constants';
import {
  PrecaturPaymentMirrorService,
  type PrecaturPaymentMirrorTarget,
} from 'src/modules/precatur-payment-mirror/services/precatur-payment-mirror.service';
import { getChangedFrozenPaymentFields } from 'src/modules/precatur-payment-mirror/utils/get-precatur-paid-reconcile-updates.util';
import {
  isPrecaturPaymentMirrored,
  isPrecaturPaymentPaid,
} from 'src/modules/precatur-payment-mirror/utils/is-precatur-payment-mirrored.util';

type RecordValues = Record<string, unknown> & { id: string };

const isMirroredAndPaid = (payment: Record<string, unknown> | undefined) =>
  isPrecaturPaymentMirrored(payment) && isPrecaturPaymentPaid(payment);

const addTarget = (
  targetsByActor: Map<string | undefined, PrecaturPaymentMirrorTarget>,
  actorMemberId: string | undefined,
  key: keyof PrecaturPaymentMirrorTarget,
  id: string,
) => {
  const target = targetsByActor.get(actorMemberId) ?? {};

  targetsByActor.set(actorMemberId, {
    ...target,
    [key]: [...(target[key] ?? []), id],
  });
};

// Negócio mudou um campo espelhado → recopia nos pagamentos ao cedente dele.
// Pagamento nasceu, foi ligado a outro negócio ou virou pagamento ao cedente
// → copia do negócio. UPSERTED não é ouvido: o ORM sempre o emite junto com
// CREATED/UPDATED (rodaria duas vezes). A cópia grava o pagamento, cujo
// evento não muda negócio nem tipo: não volta para cá.
@Injectable()
export class PrecaturPaymentMirrorListener {
  private readonly logger = new Logger(PrecaturPaymentMirrorListener.name);

  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturPaymentMirrorService: PrecaturPaymentMirrorService,
  ) {}

  @OnDatabaseBatchEvent(
    PRECATUR_PAYMENT_MIRROR_DEAL_OBJECT_NAME,
    DatabaseEventAction.UPDATED,
  )
  async handleDealUpdated(
    payload: WorkspaceEventBatch<ObjectRecordUpdateEvent<RecordValues>>,
  ) {
    const targetsByActor = new Map<
      string | undefined,
      PrecaturPaymentMirrorTarget
    >();

    for (const event of payload.events) {
      const changedFields = Object.keys(event.properties.diff ?? {});

      if (
        changedFields.some((fieldName) =>
          PRECATUR_PAYMENT_MIRROR_DEAL_FIELD_NAMES.includes(fieldName),
        )
      ) {
        addTarget(
          targetsByActor,
          event.workspaceMemberId,
          'dealIds',
          event.properties.after.id,
        );
      }
    }

    await this.sync(payload.workspaceId, targetsByActor);
  }

  // Negócio restaurado da lixeira: pode ter mudado enquanto isso (o espelho
  // pula negócio apagado)
  @OnDatabaseBatchEvent(
    PRECATUR_PAYMENT_MIRROR_DEAL_OBJECT_NAME,
    DatabaseEventAction.RESTORED,
  )
  async handleDealRestored(
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<RecordValues>>,
  ) {
    const targetsByActor = new Map<
      string | undefined,
      PrecaturPaymentMirrorTarget
    >();

    for (const event of payload.events) {
      addTarget(
        targetsByActor,
        event.workspaceMemberId,
        'dealIds',
        event.properties.after.id,
      );
    }

    await this.sync(payload.workspaceId, targetsByActor);
  }

  @OnDatabaseBatchEvent(
    PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME,
    DatabaseEventAction.CREATED,
  )
  async handlePaymentCreated(
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<RecordValues>>,
  ) {
    const targetsByActor = new Map<
      string | undefined,
      PrecaturPaymentMirrorTarget
    >();

    for (const event of payload.events) {
      if (isPrecaturPaymentMirrored(event.properties.after)) {
        addTarget(
          targetsByActor,
          event.workspaceMemberId,
          'paymentIds',
          event.properties.after.id,
        );
      }
    }

    await this.sync(payload.workspaceId, targetsByActor);
    // Criado já pago (importação, API): ele é o registro do que foi pago
    await this.reconcile(
      payload.workspaceId,
      payload.events
        .filter(({ properties: { after } }) => isMirroredAndPaid(after))
        .map(({ properties: { after }, workspaceMemberId }) => ({
          paymentId: after.id,
          preferDeal: false,
          skipPaymentFields: [],
          actorMemberId: workspaceMemberId,
        })),
    );
  }

  @OnDatabaseBatchEvent(
    PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME,
    DatabaseEventAction.UPDATED,
  )
  async handlePaymentUpdated(
    payload: WorkspaceEventBatch<ObjectRecordUpdateEvent<RecordValues>>,
  ) {
    const targetsByActor = new Map<
      string | undefined,
      PrecaturPaymentMirrorTarget
    >();

    for (const event of payload.events) {
      const { before, after } = event.properties;
      // O diff guarda relações pelo nome do campo ("negociacao"), não pela
      // coluna: compara os registros direto
      const linkChanged = [
        PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD,
        PRECATUR_PAYMENT_MIRROR_PAYMENT_TYPE_FIELD,
        // Saiu de "Pago" (volta a acompanhar os valores do negócio)
        PRECATUR_PAYMENT_MIRROR_PAYMENT_STATUS_FIELD,
      ].some(
        (fieldName) =>
          (before?.[fieldName] ?? null) !== (after?.[fieldName] ?? null),
      );

      if (linkChanged && isPrecaturPaymentMirrored(after)) {
        addTarget(
          targetsByActor,
          event.workspaceMemberId,
          'paymentIds',
          after.id,
        );
      }
    }

    await this.sync(payload.workspaceId, targetsByActor);

    // Pagamento pago com Valor / Valor de aquisição corrigido: volta ao negócio
    const paidChanges = payload.events
      .filter(
        ({ properties: { after } }) =>
          isPrecaturPaymentMirrored(after) && isPrecaturPaymentPaid(after),
      )
      .map(({ properties: { before, after }, workspaceMemberId }) => ({
        before,
        after,
        actorMemberId: workspaceMemberId,
      }));

    if (paidChanges.length === 0) {
      return;
    }

    try {
      if (
        await this.precaturMigrationModeService.isActive(payload.workspaceId)
      ) {
        return;
      }

      await this.precaturPaymentMirrorService.copyPaidValuesToDeal(
        payload.workspaceId,
        paidChanges,
      );
    } catch (error) {
      this.logger.error(
        `Payment mirror: paid values not copied to the deal (${error instanceof Error ? error.message : String(error)})`,
      );
    }

    // Passou a ser pago e ligado: acerta negócio e pagamento. Marcado como pago
    // no mesmo negócio = o negócio vale (a tela mostrava a cópia dele); ligado
    // ou tornado pagamento ao cedente já pago = o pagamento vale
    await this.reconcile(
      payload.workspaceId,
      payload.events
        .filter(
          ({ properties: { before, after } }) =>
            isMirroredAndPaid(after) && !isMirroredAndPaid(before),
        )
        .map(({ properties: { before, after }, workspaceMemberId }) => ({
          paymentId: after.id,
          preferDeal:
            isPrecaturPaymentMirrored(before) &&
            (before?.[PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD] ?? null) ===
              (after[PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD] ?? null),
          skipPaymentFields: getChangedFrozenPaymentFields(before, after),
          actorMemberId: workspaceMemberId,
        })),
    );
  }

  // Restaurado da lixeira: o negócio pode ter mudado enquanto isso
  @OnDatabaseBatchEvent(
    PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME,
    DatabaseEventAction.RESTORED,
  )
  async handlePaymentRestored(
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<RecordValues>>,
  ) {
    const targetsByActor = new Map<
      string | undefined,
      PrecaturPaymentMirrorTarget
    >();

    for (const event of payload.events) {
      const payment = event.properties.after;

      if (isPrecaturPaymentMirrored(payment)) {
        addTarget(
          targetsByActor,
          event.workspaceMemberId,
          'paymentIds',
          payment.id,
        );
      }
    }

    await this.sync(payload.workspaceId, targetsByActor);
    await this.reconcile(
      payload.workspaceId,
      payload.events
        .filter(({ properties: { after } }) => isMirroredAndPaid(after))
        .map(({ properties: { after }, workspaceMemberId }) => ({
          paymentId: after.id,
          preferDeal: false,
          skipPaymentFields: [],
          actorMemberId: workspaceMemberId,
        })),
    );
  }

  private async reconcile(
    workspaceId: string,
    items: Parameters<PrecaturPaymentMirrorService['reconcileEnteringPaid']>[1],
  ) {
    if (items.length === 0) {
      return;
    }

    try {
      if (await this.precaturMigrationModeService.isActive(workspaceId)) {
        return;
      }

      await this.precaturPaymentMirrorService.reconcileEnteringPaid(
        workspaceId,
        items,
      );
    } catch (error) {
      this.logger.error(
        `Payment mirror: paid payment not reconciled (${error instanceof Error ? error.message : String(error)})`,
      );
    }
  }

  private async sync(
    workspaceId: string,
    targetsByActor: Map<string | undefined, PrecaturPaymentMirrorTarget>,
  ) {
    if (targetsByActor.size === 0) {
      return;
    }

    try {
      // Modo migração: a carga grava em massa; o script de carga inicial do
      // espelho preenche os pagamentos depois
      if (await this.precaturMigrationModeService.isActive(workspaceId)) {
        return;
      }

      await this.precaturPaymentMirrorService.sync(workspaceId, targetsByActor);
    } catch (error) {
      this.logger.error(
        `Payment mirror sync failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
