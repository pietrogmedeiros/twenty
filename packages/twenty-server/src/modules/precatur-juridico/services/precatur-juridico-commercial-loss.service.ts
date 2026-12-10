import { Injectable, Logger } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';

import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import {
  buildPrecaturActor,
  buildPrecaturActorAuthContext,
  type PrecaturActor,
} from 'src/modules/precatur-actor/utils/build-precatur-actor.util';
import { PrecaturChatSystemMessageService } from 'src/modules/precatur-chat/services/precatur-chat-system-message.service';
import { type PrecaturChatMentionedMember } from 'src/modules/precatur-chat/utils/build-precatur-chat-system-message.util';
import {
  PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
  PRECATUR_JURIDICO_ANALYSIS_STATUS,
  PRECATUR_JURIDICO_ANALYSIS_STATUS_LABELS,
  PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
  PRECATUR_JURIDICO_DEAL_RECOVERED_TAG,
} from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';
import {
  type PrecaturJuridicoAnalysis,
  type PrecaturJuridicoDeal,
} from 'src/modules/precatur-juridico/types/precatur-juridico.types';
import { getPrecaturJuridicoDecision } from 'src/modules/precatur-juridico/utils/get-precatur-juridico-decision.util';

const getStatusLabel = (status: string | null | undefined) =>
  (isDefined(status)
    ? PRECATUR_JURIDICO_ANALYSIS_STATUS_LABELS[status]
    : undefined) ??
  status ??
  'Pré-análise';

// Combinado com o Victor (09/12/2026):
//  - o comercial deu "Perdido" → a análise sai de qualquer etapa (inclusive
//    Aprovado / Com ressalvas) para "Perdido no comercial", guardando a etapa
//    em que estava; a decisão jurídica do negócio NÃO muda;
//  - o negócio saiu de "Perdido" (recuperado) → a análise volta para a etapa
//    guardada (aprovada volta aprovada, sem refazer a pré-análise) e o negócio
//    ganha a tag "Recuperado";
//  - Reprovado continua separado: é decisão do jurídico e é ela que manda o
//    negócio para Perdido (a análise reprovada não é mexida aqui).
@Injectable()
export class PrecaturJuridicoCommercialLossService {
  private readonly logger = new Logger(
    PrecaturJuridicoCommercialLossService.name,
  );

  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly precaturChatSystemMessageService: PrecaturChatSystemMessageService,
  ) {}

  async parkAnalysisOnDealLost(
    workspaceId: string,
    dealId: string,
    actorMemberId?: string | null,
  ) {
    await this.inWorkspace(workspaceId, actorMemberId, async (actor) => {
      const analysisRepository = await this.getAnalysisRepository(workspaceId);
      const analysis = await this.findLatestAnalysis(workspaceId, dealId);

      if (
        !isDefined(analysis) ||
        analysis.status === PRECATUR_JURIDICO_ANALYSIS_STATUS.REJECTED ||
        analysis.status === PRECATUR_JURIDICO_ANALYSIS_STATUS.COMMERCIAL_LOSS
      ) {
        return;
      }

      const previousStatus =
        analysis.status ?? PRECATUR_JURIDICO_ANALYSIS_STATUS.PENDING;

      // Uma gravação só: workspace sem a etapa ou sem o campo da etapa
      // anterior recusa tudo e a análise fica onde estava (nada se perde)
      await analysisRepository.update(
        { id: analysis.id },
        {
          status: PRECATUR_JURIDICO_ANALYSIS_STATUS.COMMERCIAL_LOSS,
          etapaAntesPerdaComercial: previousStatus,
          updatedBy: actor,
        },
      );

      await this.notifyLawyer(
        workspaceId,
        dealId,
        analysis,
        `o comercial marcou o negócio como Perdido. A análise foi para "Perdido no comercial" (estava em ${getStatusLabel(previousStatus)}); se o negócio for recuperado, ela volta para essa etapa.`,
      );
    });
  }

  async restoreAnalysisOnDealRecovered(
    workspaceId: string,
    dealId: string,
    actorMemberId?: string | null,
  ) {
    await this.inWorkspace(workspaceId, actorMemberId, async (actor) => {
      const dealRepository = await this.getDealRepository(workspaceId);
      const analysisRepository = await this.getAnalysisRepository(workspaceId);

      await this.addRecoveredTag(dealRepository, dealId, actor);

      const analysis = await this.findLatestAnalysis(workspaceId, dealId);

      if (
        !isDefined(analysis) ||
        analysis.status !== PRECATUR_JURIDICO_ANALYSIS_STATUS.COMMERCIAL_LOSS
      ) {
        return;
      }

      const restoredStatus =
        analysis.etapaAntesPerdaComercial ??
        PRECATUR_JURIDICO_ANALYSIS_STATUS.PENDING;

      await analysisRepository.update(
        { id: analysis.id },
        {
          status: restoredStatus,
          etapaAntesPerdaComercial: null,
          updatedBy: actor,
        },
      );
      await dealRepository.update(
        { id: dealId },
        {
          decisaoJuridica: getPrecaturJuridicoDecision(restoredStatus),
          updatedBy: actor,
        },
      );

      await this.notifyLawyer(
        workspaceId,
        dealId,
        analysis,
        `o comercial recuperou o negócio. A análise voltou para ${getStatusLabel(restoredStatus)}.`,
      );
    });
  }

  // Gravado à parte: workspace sem a tag (ou sem o campo) não pode deixar de
  // devolver a análise para a etapa dela
  private async addRecoveredTag(
    dealRepository: Awaited<
      ReturnType<PrecaturJuridicoCommercialLossService['getDealRepository']>
    >,
    dealId: string,
    actor: PrecaturActor,
  ) {
    try {
      const deal = await dealRepository.findOne({ where: { id: dealId } });

      if (!isDefined(deal)) {
        return;
      }

      const marks = deal.recuperado ?? [];

      if (marks.includes(PRECATUR_JURIDICO_DEAL_RECOVERED_TAG)) {
        return;
      }

      await dealRepository.update(
        { id: dealId },
        {
          recuperado: [...marks, PRECATUR_JURIDICO_DEAL_RECOVERED_TAG],
          updatedBy: actor,
        },
      );
    } catch (error) {
      this.logger.warn(
        `Tag Recuperado não gravada na negociação ${dealId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  // Aviso no bate-papo do negócio (a conversa única do caso), mencionando o
  // advogado responsável da análise
  private async notifyLawyer(
    workspaceId: string,
    dealId: string,
    analysis: PrecaturJuridicoAnalysis,
    text: string,
  ) {
    const dealRepository = await this.getDealRepository(workspaceId);
    const deal = await dealRepository.findOne({ where: { id: dealId } });
    const lawyers = isDefined(analysis.advogadoResponsavelId)
      ? await this.findMembers(workspaceId, analysis.advogadoResponsavelId)
      : [];

    await this.precaturChatSystemMessageService.post({
      workspaceId,
      targetObjectNameSingular: PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
      targetRecordId: dealId,
      targetRecordLabel: deal?.name ?? analysis.name ?? 'Negociação',
      mentionedMembers: lawyers,
      text,
    });
  }

  private async findLatestAnalysis(
    workspaceId: string,
    dealId: string,
  ): Promise<PrecaturJuridicoAnalysis | null> {
    const analysisRepository = await this.getAnalysisRepository(workspaceId);
    const [analysis] = await analysisRepository.find({
      where: { negociacaoId: dealId },
      order: { createdAt: 'DESC' },
      take: 1,
    });

    return analysis ?? null;
  }

  private async findMembers(
    workspaceId: string,
    memberId: string,
  ): Promise<PrecaturChatMentionedMember[]> {
    const memberRepository =
      await this.globalWorkspaceOrmManager.getRepository<PrecaturChatMentionedMember>(
        workspaceId,
        'workspaceMember',
        { shouldBypassPermissionChecks: true },
      );
    const member = await memberRepository.findOne({ where: { id: memberId } });

    return isDefined(member) ? [member] : [];
  }

  private getDealRepository(workspaceId: string) {
    return this.globalWorkspaceOrmManager.getRepository<PrecaturJuridicoDeal>(
      workspaceId,
      PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
      { shouldBypassPermissionChecks: true },
    );
  }

  private getAnalysisRepository(workspaceId: string) {
    return this.globalWorkspaceOrmManager.getRepository<PrecaturJuridicoAnalysis>(
      workspaceId,
      PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
      { shouldBypassPermissionChecks: true },
    );
  }

  // Grava em nome de quem moveu o negócio (o histórico mostra a pessoa)
  private inWorkspace<T>(
    workspaceId: string,
    actorMemberId: string | null | undefined,
    callback: (actor: PrecaturActor) => Promise<T>,
  ) {
    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const [member] = isDefined(actorMemberId)
          ? await this.findMembers(workspaceId, actorMemberId)
          : [];

        return callback(buildPrecaturActor(member ?? null));
      },
      buildPrecaturActorAuthContext(workspaceId, actorMemberId),
    );
  }
}
