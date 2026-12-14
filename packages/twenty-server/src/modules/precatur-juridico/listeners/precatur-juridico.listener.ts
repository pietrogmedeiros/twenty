import { Injectable, Logger } from '@nestjs/common';

import {
  type ObjectRecordCreateEvent,
  type ObjectRecordUpdateEvent,
} from 'twenty-shared/database-events';
import { isNonEmptyString } from '@sniptt/guards';
import { isDefined } from 'twenty-shared/utils';

import { OnDatabaseBatchEvent } from 'src/engine/api/graphql/graphql-query-runner/decorators/on-database-batch-event.decorator';
import { DatabaseEventAction } from 'src/engine/api/graphql/graphql-query-runner/enums/database-event-action';
import { type WorkspaceEventBatch } from 'src/engine/workspace-event-emitter/types/workspace-event-batch.type';
import {
  PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
  PRECATUR_JURIDICO_ANALYSIS_STATUS,
  PRECATUR_JURIDICO_DEAL_CLOSED_STAGE_VALUE,
  PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
  PRECATUR_JURIDICO_DEAL_REJECTED_STAGE_VALUE,
  PRECATUR_JURIDICO_DEAL_STAGE_VALUE,
  PRECATUR_JURIDICO_PAYMENT_OBJECT_NAME,
} from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';
import { PrecaturJuridicoCommercialLossService } from 'src/modules/precatur-juridico/services/precatur-juridico-commercial-loss.service';
import { PrecaturJuridicoPaymentService } from 'src/modules/precatur-juridico/services/precatur-juridico-payment.service';
import { PrecaturJuridicoPostPurchaseService } from 'src/modules/precatur-juridico/services/precatur-juridico-post-purchase.service';
import { PrecaturJuridicoService } from 'src/modules/precatur-juridico/services/precatur-juridico.service';
import {
  type PrecaturJuridicoAnalysis,
  type PrecaturJuridicoDeal,
  type PrecaturJuridicoPayment,
} from 'src/modules/precatur-juridico/types/precatur-juridico.types';
import { isPrecaturJuridicoPaidToAssignor } from 'src/modules/precatur-juridico/utils/is-precatur-juridico-paid-to-assignor.util';
import { PRECATUR_DEAL_SUMMARY_DEAL_FIELD_NAMES } from 'src/modules/precatur-deal-summary/constants/precatur-deal-summary.constants';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

// Mudanças do negócio que não mexem em nada exigido pela regra da Due (as
// próprias automações gravam esses campos): não reconferem a Due
const DEAL_FIELDS_IGNORED_FOR_DUE: readonly string[] = [
  'aceite',
  'status',
  'decisaoJuridica',
  'advogadoJuridico',
  'recuperado',
  'entrouNaEtapaEm',
  'motivoPerda',
  'detalhePerda',
  'updatedBy',
  'updatedAt',
  'position',
  'searchVector',
  // Resumo: cópia da análise gravada pelo sistema, e a UF (carga em massa)
  ...PRECATUR_DEAL_SUMMARY_DEAL_FIELD_NAMES,
  'uf',
];

// Campos do anexo usados para achar a análise do documento (pasta do
// precatório, negócio ou a própria análise)
type PrecaturAttachment = {
  id: string;
  tipoDocumento?: string | null;
  targetPrecatorioId?: string | null;
  targetNegociacaoId?: string | null;
  targetAnaliseJuridicaId?: string | null;
};

// Negócio entrou em "Jurídico" → espelha na Análise Jurídica.
// Status da análise mudou → devolve a decisão para o negócio.
// Negócio foi para Perdido → análise para "Perdido no comercial"; saiu de
// Perdido → análise volta para a etapa em que estava + tag "Recuperado".
// Pré-análise finalizada + aceite + documentos da Due → análise vai para a
// Due (conferido no aceite, na pré-análise finalizada e a cada anexo).
// Negócio entrou em "Fechado" → abre o pagamento ao cedente (Previsto).
// Pagamento criado pela negociação → completa com os dados do negócio.
// Pagamento ao cedente pago → abre o Acompanhamento Pós-Compra.
// Negócio e análise são gravados em nome de quem fez a mudança que disparou
// a automação (event.workspaceMemberId), não do "Sistema".
@Injectable()
export class PrecaturJuridicoListener {
  private readonly logger = new Logger(PrecaturJuridicoListener.name);

  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturJuridicoService: PrecaturJuridicoService,
    private readonly precaturJuridicoPostPurchaseService: PrecaturJuridicoPostPurchaseService,
    private readonly precaturJuridicoPaymentService: PrecaturJuridicoPaymentService,
    private readonly precaturJuridicoCommercialLossService: PrecaturJuridicoCommercialLossService,
  ) {}

  @OnDatabaseBatchEvent(
    PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
    DatabaseEventAction.CREATED,
  )
  async handleDealCreatedEvent(
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<PrecaturJuridicoDeal>>,
  ) {
    // Modo migração: o script do Bitrix grava registros já na etapa final
    if (await this.precaturMigrationModeService.isActive(payload.workspaceId)) {
      return;
    }

    for (const event of payload.events) {
      const deal = event.properties.after;

      if (deal.status === PRECATUR_JURIDICO_DEAL_STAGE_VALUE) {
        await this.run(() =>
          this.precaturJuridicoService.mirrorDealToJuridico(
            payload.workspaceId,
            deal.id,
            event.workspaceMemberId,
          ),
        );
      }
    }
  }

  @OnDatabaseBatchEvent(
    PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
    DatabaseEventAction.UPDATED,
  )
  async handleDealUpdatedEvent(
    payload: WorkspaceEventBatch<ObjectRecordUpdateEvent<PrecaturJuridicoDeal>>,
  ) {
    // Modo migração: o script do Bitrix grava registros já na etapa final
    if (await this.precaturMigrationModeService.isActive(payload.workspaceId)) {
      return;
    }

    for (const event of payload.events) {
      const { before, after } = event.properties;

      // Comercial marcou o aceite da proposta → a análise vai para a Due se
      // já estiver tudo pronto; senão o bate-papo avisa o que falta
      if (
        isDefined(event.properties.diff?.aceite) &&
        after.aceite === true &&
        before.aceite !== true
      ) {
        await this.run(() =>
          this.precaturJuridicoService.startDueWhenReady(
            payload.workspaceId,
            { dealIds: [after.id] },
            { actorMemberId: event.workspaceMemberId, notifyMissing: true },
          ),
        );
      }

      const stageChanged =
        isDefined(event.properties.diff?.status) &&
        after.status !== before.status;

      // Comercial perdeu o negócio → análise para "Perdido no comercial";
      // recuperou → análise volta para a etapa em que estava (antes do
      // espelho abaixo, que lê a etapa da análise) e o negócio ganha a tag
      // Negócio fechado → pagamento ao cedente (Previsto, valor = Valor Cedente)
      if (
        stageChanged &&
        after.status === PRECATUR_JURIDICO_DEAL_CLOSED_STAGE_VALUE
      ) {
        await this.run(async () => {
          await this.precaturJuridicoPaymentService.openForClosedDeal(
            payload.workspaceId,
            after.id,
          );
        });
      }

      if (
        stageChanged &&
        after.status === PRECATUR_JURIDICO_DEAL_REJECTED_STAGE_VALUE
      ) {
        await this.run(() =>
          this.precaturJuridicoCommercialLossService.parkAnalysisOnDealLost(
            payload.workspaceId,
            after.id,
            event.workspaceMemberId,
          ),
        );
      } else if (
        stageChanged &&
        before.status === PRECATUR_JURIDICO_DEAL_REJECTED_STAGE_VALUE
      ) {
        await this.run(() =>
          this.precaturJuridicoCommercialLossService.restoreAnalysisOnDealRecovered(
            payload.workspaceId,
            after.id,
            event.workspaceMemberId,
          ),
        );
        // A análise pode ter voltado para a Pré-análise finalizada com o aceite
        // e os documentos juntados enquanto o negócio estava perdido
        await this.run(() =>
          this.precaturJuridicoService.startDueWhenReady(
            payload.workspaceId,
            { dealIds: [after.id] },
            { actorMemberId: event.workspaceMemberId },
          ),
        );
      }

      // Campo do negócio que a regra da Due pode exigir mudou (estado civil,
      // Nº do precatório, itens "negociacao:..."): com o aceite marcado, pode ter
      // sido o último que faltava
      const changedFields = Object.keys(event.properties.diff ?? {});

      if (
        after.aceite === true &&
        before.aceite === true &&
        changedFields.some(
          (fieldName) =>
            !DEAL_FIELDS_IGNORED_FOR_DUE.includes(fieldName) &&
            !fieldName.startsWith('followUp'),
        )
      ) {
        await this.run(() =>
          this.precaturJuridicoService.startDueWhenReady(
            payload.workspaceId,
            { dealIds: [after.id] },
            { actorMemberId: event.workspaceMemberId },
          ),
        );
      }

      // Dados bancários preenchidos: completam o pagamento ao cedente que ainda
      // estiver sem conta (nunca sobrescrevem o que o Financeiro gravou)
      if (isDefined(event.properties.diff?.dadosBancarios)) {
        await this.run(async () => {
          await this.precaturJuridicoPaymentService.fillDealPayments(
            payload.workspaceId,
            after.id,
          );
        });
      }

      if (
        !stageChanged ||
        after.status !== PRECATUR_JURIDICO_DEAL_STAGE_VALUE
      ) {
        continue;
      }

      await this.run(() =>
        this.precaturJuridicoService.mirrorDealToJuridico(
          payload.workspaceId,
          after.id,
          event.workspaceMemberId,
        ),
      );
    }
  }

  @OnDatabaseBatchEvent(
    PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.UPDATED,
  )
  async handleAnalysisUpdatedEvent(
    payload: WorkspaceEventBatch<
      ObjectRecordUpdateEvent<PrecaturJuridicoAnalysis>
    >,
  ) {
    // Modo migração: o script do Bitrix grava registros já na etapa final
    if (await this.precaturMigrationModeService.isActive(payload.workspaceId)) {
      return;
    }

    for (const event of payload.events) {
      const { before, after } = event.properties;

      if (!isDefined(after.negociacaoId)) {
        continue;
      }

      const dealId = after.negociacaoId;

      // Advogado responsável mudou: o negócio mostra o mesmo advogado
      if (
        (before.advogadoResponsavelId ?? null) !==
        (after.advogadoResponsavelId ?? null)
      ) {
        await this.run(() =>
          this.precaturJuridicoService.syncLawyerToDeal(
            payload.workspaceId,
            dealId,
            after.advogadoResponsavelId ?? null,
            event.workspaceMemberId,
          ),
        );
      }

      if (
        !isDefined(event.properties.diff?.status) ||
        after.status === before.status
      ) {
        continue;
      }

      // "Perdido no comercial" não é decisão do jurídico: entrar nela não mexe
      // no negócio, e a volta (recuperação) já devolve a decisão ao negócio.
      // Só a reprovação feita pelo jurídico a partir dela segue o fluxo normal.
      if (
        after.status === PRECATUR_JURIDICO_ANALYSIS_STATUS.COMMERCIAL_LOSS ||
        (before.status === PRECATUR_JURIDICO_ANALYSIS_STATUS.COMMERCIAL_LOSS &&
          after.status !== PRECATUR_JURIDICO_ANALYSIS_STATUS.REJECTED)
      ) {
        continue;
      }

      await this.run(() =>
        this.precaturJuridicoService.syncDecisionToDeal(
          payload.workspaceId,
          dealId,
          after.status,
          after.id,
          before.status,
          {
            actorMemberId: event.workspaceMemberId,
            rejectionReason: after.motivoReprovacao,
            rejectionDetail: after.detalheReprovacao,
          },
        ),
      );

      // Pré-análise finalizada: se o aceite e os documentos já estão lá, a
      // análise segue direto para a Due
      if (
        after.status === PRECATUR_JURIDICO_ANALYSIS_STATUS.PRE_ANALYSIS_DONE
      ) {
        await this.run(() =>
          this.precaturJuridicoService.startDueWhenReady(
            payload.workspaceId,
            { analysisIds: [after.id] },
            { actorMemberId: event.workspaceMemberId },
          ),
        );
      }
    }
  }

  // Documento anexado (ou com o tipo trocado) na pasta do precatório, no
  // negócio ou na análise: pode ter sido o último que faltava para a Due
  @OnDatabaseBatchEvent('attachment', DatabaseEventAction.CREATED)
  async handleAttachmentCreatedEvent(
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<PrecaturAttachment>>,
  ) {
    await this.checkDueForAttachments(
      payload.workspaceId,
      payload.events.map((event) => event.properties.after),
      payload.events[0]?.workspaceMemberId,
    );
  }

  @OnDatabaseBatchEvent('attachment', DatabaseEventAction.UPDATED)
  async handleAttachmentUpdatedEvent(
    payload: WorkspaceEventBatch<ObjectRecordUpdateEvent<PrecaturAttachment>>,
  ) {
    await this.checkDueForAttachments(
      payload.workspaceId,
      payload.events
        .filter(
          ({ properties: { before, after } }) =>
            before.tipoDocumento !== after.tipoDocumento ||
            before.targetPrecatorioId !== after.targetPrecatorioId ||
            before.targetNegociacaoId !== after.targetNegociacaoId ||
            before.targetAnaliseJuridicaId !== after.targetAnaliseJuridicaId,
        )
        .map((event) => event.properties.after),
      payload.events[0]?.workspaceMemberId,
    );
  }

  private async checkDueForAttachments(
    workspaceId: string,
    attachments: PrecaturAttachment[],
    actorMemberId?: string | null,
  ) {
    const typed = attachments.filter((attachment) =>
      isNonEmptyString(attachment?.tipoDocumento),
    );

    if (typed.length === 0) {
      return;
    }

    // Modo migração: a importação anexa milhares de arquivos
    if (await this.precaturMigrationModeService.isActive(workspaceId)) {
      return;
    }

    const idsOf = (key: keyof PrecaturAttachment) => [
      ...new Set(
        typed
          .map((attachment) => attachment[key])
          .filter((id): id is string => isNonEmptyString(id)),
      ),
    ];

    await this.run(() =>
      this.precaturJuridicoService.startDueWhenReady(
        workspaceId,
        {
          precatorioIds: idsOf('targetPrecatorioId'),
          dealIds: idsOf('targetNegociacaoId'),
          analysisIds: idsOf('targetAnaliseJuridicaId'),
        },
        { actorMemberId },
      ),
    );
  }

  @OnDatabaseBatchEvent(
    PRECATUR_JURIDICO_PAYMENT_OBJECT_NAME,
    DatabaseEventAction.CREATED,
  )
  async handlePaymentCreatedEvent(
    payload: WorkspaceEventBatch<
      ObjectRecordCreateEvent<PrecaturJuridicoPayment>
    >,
  ) {
    // Modo migração: o script do Bitrix grava registros já na etapa final
    if (await this.precaturMigrationModeService.isActive(payload.workspaceId)) {
      return;
    }

    for (const event of payload.events) {
      const payment = event.properties.after;

      // Criado pela negociação: completa com os dados do negócio antes de abrir
      // o Pós-compra (que relê o pagamento e confere se está pago ao cedente).
      const filled = isDefined(payment.negociacaoId)
        ? await this.runAndReturn(() =>
            this.precaturJuridicoPaymentService.fillFromDeal(
              payload.workspaceId,
              payment.id,
            ),
          )
        : false;

      if (filled === true || isPrecaturJuridicoPaidToAssignor(payment)) {
        await this.run(() =>
          this.precaturJuridicoPostPurchaseService.openForPaidPayment(
            payload.workspaceId,
            payment.id,
          ),
        );
      }
    }
  }

  @OnDatabaseBatchEvent(
    PRECATUR_JURIDICO_PAYMENT_OBJECT_NAME,
    DatabaseEventAction.UPDATED,
  )
  async handlePaymentUpdatedEvent(
    payload: WorkspaceEventBatch<
      ObjectRecordUpdateEvent<PrecaturJuridicoPayment>
    >,
  ) {
    // Modo migração: o script do Bitrix grava registros já na etapa final
    if (await this.precaturMigrationModeService.isActive(payload.workspaceId)) {
      return;
    }

    for (const event of payload.events) {
      const { before, after } = event.properties;
      // O diff do evento guarda relações pelo nome do campo ("negociacao"),
      // não pela coluna ("negociacaoId"): compara os registros direto.
      const dealChanged =
        (before.negociacaoId ?? null) !== (after.negociacaoId ?? null);
      const precatorioChanged =
        (before.precatorioId ?? null) !== (after.precatorioId ?? null);

      // Pagamento existente ligado agora a uma negociação: completa também
      if (isDefined(after.negociacaoId) && !isDefined(before.negociacaoId)) {
        await this.run(async () => {
          await this.precaturJuridicoPaymentService.fillFromDeal(
            payload.workspaceId,
            after.id,
          );
        });
      }

      // Abre o Pós-compra quando passa a ser pago, ou quando um pagamento já
      // pago ganha o vínculo (precatório/negociação) completado pelo sistema.
      // A abertura é idempotente (um acompanhamento por pagamento).
      const becamePaid =
        !isPrecaturJuridicoPaidToAssignor(before) &&
        isPrecaturJuridicoPaidToAssignor(after);
      const gotLinkedWhilePaid =
        isPrecaturJuridicoPaidToAssignor(after) &&
        (precatorioChanged || dealChanged);

      if (!becamePaid && !gotLinkedWhilePaid) {
        continue;
      }

      await this.run(() =>
        this.precaturJuridicoPostPurchaseService.openForPaidPayment(
          payload.workspaceId,
          after.id,
        ),
      );
    }
  }

  private async run(action: () => Promise<void>) {
    await this.runAndReturn(action);
  }

  private async runAndReturn<T>(action: () => Promise<T>) {
    try {
      return await action();
    } catch (error) {
      this.logger.error(
        `Jurídico mirror failed: ${error instanceof Error ? error.message : String(error)}`,
      );

      return undefined;
    }
  }
}
