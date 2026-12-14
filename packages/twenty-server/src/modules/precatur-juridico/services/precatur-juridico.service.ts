import { Injectable, Logger } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';
import { In, IsNull } from 'typeorm';

import { CommonQueryRunnerException } from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import {
  buildPrecaturActor,
  buildPrecaturActorAuthContext,
  type PrecaturActor,
} from 'src/modules/precatur-actor/utils/build-precatur-actor.util';
import { PRECATUR_CHAT_MESSAGE_OBJECT_NAME } from 'src/modules/precatur-chat/constants/precatur-chat-object-names.constant';
import { PrecaturChatSystemMessageService } from 'src/modules/precatur-chat/services/precatur-chat-system-message.service';
import { type PrecaturChatMentionedMember } from 'src/modules/precatur-chat/utils/build-precatur-chat-system-message.util';
import { PRECATUR_DIREITO_CREDITORIO } from 'src/modules/precatur-direito-creditorio/constants/precatur-direito-creditorio.constants';
import {
  formatPrecaturCurrency,
  type PrecaturCurrencyValue,
} from 'src/modules/precatur-direito-creditorio/utils/format-precatur-currency.util';
import {
  PRECATUR_JURIDICO_ANALYSIS_FINAL_STATUSES,
  PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
  PRECATUR_JURIDICO_ANALYSIS_STAGE_FIELD_NAME,
  PRECATUR_JURIDICO_ANALYSIS_STATUS,
  PRECATUR_JURIDICO_DEAL_LOSS_REASON_REJECTED,
  PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
  PRECATUR_JURIDICO_DEAL_PRE_ANALYSIS_DONE_STAGE_VALUE,
  PRECATUR_JURIDICO_DEAL_REJECTED_STAGE_VALUE,
  PRECATUR_JURIDICO_DEAL_STAGE_VALUE,
  PRECATUR_JURIDICO_DECISION,
} from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';
import {
  type PrecaturJuridicoAnalysis,
  type PrecaturJuridicoDeal,
} from 'src/modules/precatur-juridico/types/precatur-juridico.types';
import {
  buildPrecaturJuridicoLossDetail,
  getPrecaturJuridicoRejectionReasonLabel,
} from 'src/modules/precatur-juridico/utils/build-precatur-juridico-loss-detail.util';
import { getPrecaturJuridicoDecision } from 'src/modules/precatur-juridico/utils/get-precatur-juridico-decision.util';
import { PrecaturStageRuleValidatorService } from 'src/modules/precatur-stage-rules/services/precatur-stage-rule-validator.service';

// Decisão final do jurídico: o closer fica sabendo no bate-papo do negócio
const FINAL_DECISION_NOTICES: Partial<Record<string, string>> = {
  [PRECATUR_JURIDICO_DECISION.APPROVED]:
    'o jurídico aprovou a análise. O negócio está liberado para o Fechado.',
  [PRECATUR_JURIDICO_DECISION.APPROVED_WITH_CAVEATS]:
    'o jurídico aprovou a análise com ressalvas (veja as ressalvas na análise). O negócio está liberado para o Fechado.',
  [PRECATUR_JURIDICO_DECISION.REJECTED]:
    'o jurídico reprovou a análise. O negócio foi movido para Perdido.',
};

@Injectable()
export class PrecaturJuridicoService {
  private readonly logger = new Logger(PrecaturJuridicoService.name);

  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly precaturChatSystemMessageService: PrecaturChatSystemMessageService,
    private readonly precaturStageRuleValidatorService: PrecaturStageRuleValidatorService,
  ) {}

  // Negócio entrou em "Jurídico": abre (ou reaproveita) a Análise Jurídica
  // ligada a ele. Reprovada antes volta para a Pré-análise; aprovada continua valendo.
  async mirrorDealToJuridico(
    workspaceId: string,
    dealId: string,
    actorMemberId?: string | null,
  ) {
    await this.inWorkspace(workspaceId, actorMemberId, async (actor) => {
      const dealRepository = await this.getDealRepository(workspaceId);
      const analysisRepository = await this.getAnalysisRepository(workspaceId);

      const deal = await dealRepository.findOne({ where: { id: dealId } });

      if (!isDefined(deal)) {
        return;
      }

      const analysis =
        (await this.findLatestAnalysis(analysisRepository, {
          negociacaoId: dealId,
        })) ??
        // Importadas do Bitrix ficaram presas só ao Precatório
        (isDefined(deal.precatorioId)
          ? await this.findLatestAnalysis(analysisRepository, {
              precatorioId: deal.precatorioId,
              negociacaoId: IsNull(),
            })
          : null);

      let analysisStatus: string | null;

      if (isDefined(analysis)) {
        // Análise solta no precatório (sem negociação) é de outro caso: a
        // decisão final dela não vale para este negócio, senão bastaria
        // escolher um precatório já aprovado para pular o jurídico.
        const isAdoptedFromAnotherCase = analysis.negociacaoId !== dealId;

        analysisStatus =
          analysis.status === PRECATUR_JURIDICO_ANALYSIS_STATUS.REJECTED ||
          (isAdoptedFromAnotherCase &&
            isDefined(analysis.status) &&
            PRECATUR_JURIDICO_ANALYSIS_FINAL_STATUSES.includes(analysis.status))
            ? PRECATUR_JURIDICO_ANALYSIS_STATUS.PENDING
            : analysis.status;

        await analysisRepository.update(
          { id: analysis.id },
          { negociacaoId: dealId, status: analysisStatus, updatedBy: actor },
        );

        // Análise adotada agora: a conversa própria dela passa a ser a do
        // negócio (uma conversa por caso; a tela da análise mostra a do negócio)
        if (analysis.negociacaoId !== dealId) {
          await this.moveAnalysisChatToDeal(
            workspaceId,
            analysis.id,
            dealId,
            deal.name ?? null,
          );
        }
      } else {
        analysisStatus = PRECATUR_JURIDICO_ANALYSIS_STATUS.PENDING;

        await analysisRepository.save({
          createdBy: actor,
          updatedBy: actor,
          name: deal.name,
          status: analysisStatus,
          negociacaoId: dealId,
          precatorioId: deal.precatorioId,
        });
      }

      await dealRepository.update(
        { id: dealId },
        {
          decisaoJuridica: getPrecaturJuridicoDecision(analysisStatus),
          updatedBy: actor,
        },
      );

      // Gravado à parte: workspace ainda sem o campo "Advogado jurídico" na
      // negociação não pode perder o espelho da decisão acima
      if (isDefined(analysis)) {
        await this.updateDealLawyer(
          dealRepository,
          dealId,
          analysis.advogadoResponsavelId ?? null,
          actor,
        );
      }
    });
  }

  // Advogado responsável da análise mudou: o negócio mostra o mesmo advogado
  async syncLawyerToDeal(
    workspaceId: string,
    dealId: string,
    lawyerId: string | null,
    actorMemberId?: string | null,
  ) {
    await this.inWorkspace(workspaceId, actorMemberId, async (actor) => {
      const dealRepository = await this.getDealRepository(workspaceId);

      await this.updateDealLawyer(dealRepository, dealId, lawyerId, actor);
    });
  }

  // Sem o campo no workspace (metadados ainda não aplicados), só registra
  private async updateDealLawyer(
    dealRepository: Awaited<
      ReturnType<PrecaturJuridicoService['getDealRepository']>
    >,
    dealId: string,
    lawyerId: string | null,
    actor: PrecaturActor,
  ) {
    try {
      await dealRepository.update(
        { id: dealId },
        { advogadoJuridicoId: lawyerId, updatedBy: actor },
      );
    } catch (error) {
      this.logger.warn(
        `Advogado jurídico não copiado para a negociação ${dealId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  // Status da análise mudou: reflete a decisão no negócio e, se reprovada,
  // manda o negócio para "Perdido" com o motivo da perda. Pré-análise
  // finalizada avisa o closer de que a proposta está liberada (com valor
  // atualizado e deságio). Tudo gravado em nome de quem mudou a análise.
  async syncDecisionToDeal(
    workspaceId: string,
    dealId: string,
    analysisStatus: string | null,
    analysisId?: string,
    previousAnalysisStatus?: string | null,
    {
      actorMemberId,
      rejectionReason,
      rejectionDetail,
    }: {
      // Quem mudou a análise: o negócio é gravado em nome dessa pessoa
      actorMemberId?: string | null;
      // Motivo e detalhe da reprovação informados na análise
      rejectionReason?: string | null;
      rejectionDetail?: string | null;
    } = {},
  ) {
    await this.inWorkspace(workspaceId, actorMemberId, async (actor) => {
      const dealRepository = await this.getDealRepository(workspaceId);
      const decision = getPrecaturJuridicoDecision(analysisStatus);
      const isRejected = decision === PRECATUR_JURIDICO_DECISION.REJECTED;

      await dealRepository.update(
        { id: dealId },
        isRejected
          ? {
              decisaoJuridica: decision,
              status: PRECATUR_JURIDICO_DEAL_REJECTED_STAGE_VALUE,
              updatedBy: actor,
            }
          : { decisaoJuridica: decision, updatedBy: actor },
      );

      if (isRejected) {
        await this.updateDealLossReason(
          dealRepository,
          dealId,
          buildPrecaturJuridicoLossDetail({
            actorName: isDefined(actor.workspaceMemberId)
              ? actor.name
              : undefined,
            reason: rejectionReason,
            detail: rejectionDetail,
          }),
        );
      }

      if (
        decision === PRECATUR_JURIDICO_DECISION.PRE_ANALYSIS_DONE &&
        isDefined(analysisId)
      ) {
        const movedToPreAnalysisDoneStage =
          await this.moveDealToPreAnalysisDoneStage(
            dealRepository,
            dealId,
            actor,
          );

        await this.notifyPreAnalysisDone(
          workspaceId,
          dealId,
          analysisId,
          previousAnalysisStatus ===
            PRECATUR_JURIDICO_ANALYSIS_STATUS.CREDIT_RIGHT,
          movedToPreAnalysisDoneStage,
        );
      }

      const finalDecisionText = isRejected
        ? this.buildRejectionNotice(rejectionReason)
        : isDefined(decision)
          ? FINAL_DECISION_NOTICES[decision]
          : undefined;

      if (isDefined(finalDecisionText)) {
        await this.notifyCloser(workspaceId, dealId, finalDecisionText);
      }
    });
  }

  // Pré-análise finalizada (13/12/2026): o negócio que ainda está em
  // "Jurídico" vai para a etapa "Pré-análise finalizada", como era no Bitrix.
  // Negócio em outra etapa (já na proposta, em Stand by, Perdido...) fica
  // onde está. Gravado à parte, como o motivo da perda: workspace sem a
  // opção não pode deixar de gravar a decisão nem de avisar o closer.
  private async moveDealToPreAnalysisDoneStage(
    dealRepository: Awaited<
      ReturnType<PrecaturJuridicoService['getDealRepository']>
    >,
    dealId: string,
    actor: PrecaturActor,
  ): Promise<boolean> {
    const deal = await dealRepository.findOne({ where: { id: dealId } });

    if (deal?.status !== PRECATUR_JURIDICO_DEAL_STAGE_VALUE) {
      return false;
    }

    try {
      await dealRepository.update(
        { id: dealId },
        {
          status: PRECATUR_JURIDICO_DEAL_PRE_ANALYSIS_DONE_STAGE_VALUE,
          updatedBy: actor,
        },
      );

      return true;
    } catch (error) {
      this.logger.warn(
        `Negociação ${dealId} não movida para Pré-análise finalizada: ${error instanceof Error ? error.message : String(error)}`,
      );

      return false;
    }
  }

  // Gravado à parte: workspace ainda sem os campos de perda não pode deixar
  // de mover o negócio para "Perdido" (a regra de etapa do Perdido exige o
  // motivo na tela, mas a automação grava direto, sem passar por ela)
  private async updateDealLossReason(
    dealRepository: Awaited<
      ReturnType<PrecaturJuridicoService['getDealRepository']>
    >,
    dealId: string,
    detail: string,
  ) {
    try {
      await dealRepository.update(
        { id: dealId },
        {
          motivoPerda: PRECATUR_JURIDICO_DEAL_LOSS_REASON_REJECTED,
          detalhePerda: detail,
        },
      );
    } catch (error) {
      this.logger.warn(
        `Motivo da perda não gravado na negociação ${dealId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  // O closer já fica sabendo do motivo no aviso
  private buildRejectionNotice(rejectionReason?: string | null) {
    const label = getPrecaturJuridicoRejectionReasonLabel(rejectionReason);

    return isDefined(label)
      ? `o jurídico reprovou a análise (motivo: ${label}). O negócio foi movido para Perdido.`
      : FINAL_DECISION_NOTICES[PRECATUR_JURIDICO_DECISION.REJECTED];
  }

  // Aviso no bate-papo do negócio, mencionando o closer
  private async notifyCloser(
    workspaceId: string,
    dealId: string,
    text: string,
  ) {
    const dealRepository = await this.getDealRepository(workspaceId);
    const deal = await dealRepository.findOne({ where: { id: dealId } });

    if (!isDefined(deal)) {
      return;
    }

    const members = isDefined(deal.responsavelComercialId)
      ? await this.findMembers(workspaceId, deal.responsavelComercialId)
      : [];

    await this.precaturChatSystemMessageService.post({
      workspaceId,
      targetObjectNameSingular: PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
      targetRecordId: deal.id,
      targetRecordLabel: deal.name ?? 'Negociação',
      mentionedMembers: members,
      text,
    });
  }

  // Due automática (10/12/2026): a análise vai sozinha da "Pré-análise
  // finalizada" para a "Due" quando TUDO estiver pronto, seja qual for o último
  // a acontecer: aceite marcado no negócio, pré-análise finalizada e o que a
  // regra de etapa da Due exige (documentos pessoais, processo do precatório,
  // "negociacao:aceite"...). Chamada no aceite, na pré-análise finalizada e a
  // cada documento anexado. A conferência é a mesma da regra de etapa (o
  // validador), então a Due nunca começa com algo faltando. Só vale a análise
  // mais recente de cada negócio.
  // notifyMissing: no aceite, avisa no bate-papo o que ainda falta (uma vez).
  async startDueWhenReady(
    workspaceId: string,
    {
      dealIds = [],
      analysisIds = [],
      precatorioIds = [],
    }: { dealIds?: string[]; analysisIds?: string[]; precatorioIds?: string[] },
    {
      actorMemberId,
      notifyMissing = false,
    }: { actorMemberId?: string | null; notifyMissing?: boolean } = {},
  ) {
    const candidates = await this.findDueCandidates(workspaceId, {
      dealIds,
      analysisIds,
      precatorioIds,
    });

    if (notifyMissing && candidates.length === 0) {
      await this.notifyAcceptanceWaitingPreAnalysis(
        workspaceId,
        dealIds,
        actorMemberId,
      );
    }

    for (const analysis of candidates) {
      const missing = await this.getDueMissingItems(workspaceId, analysis.id);

      if (missing === null) {
        await this.moveAnalysisToDue(workspaceId, analysis, actorMemberId);
      } else if (notifyMissing && isDefined(analysis.negociacaoId)) {
        await this.inWorkspace(workspaceId, actorMemberId, async () => {
          await this.notifyCloser(
            workspaceId,
            analysis.negociacaoId as string,
            `o aceite foi registrado. A análise vai para a Due sozinha assim que estiver completa${missing.length > 0 ? `; falta: ${missing}` : ''}.`,
          );
        });
      }
    }
  }

  // Análises na "Pré-análise finalizada", mais recentes do seu negócio, com o
  // aceite marcado no negócio
  private async findDueCandidates(
    workspaceId: string,
    {
      dealIds,
      analysisIds,
      precatorioIds,
    }: { dealIds: string[]; analysisIds: string[]; precatorioIds: string[] },
  ): Promise<PrecaturJuridicoAnalysis[]> {
    return this.inWorkspace(workspaceId, null, async () => {
      const analysisRepository = await this.getAnalysisRepository(workspaceId);
      const dealRepository = await this.getDealRepository(workspaceId);
      const pending = PRECATUR_JURIDICO_ANALYSIS_STATUS.PRE_ANALYSIS_DONE;

      const found = [
        ...(dealIds.length > 0
          ? await analysisRepository.find({
              where: { negociacaoId: In(dealIds), status: pending },
            })
          : []),
        ...(analysisIds.length > 0
          ? await analysisRepository.find({
              where: { id: In(analysisIds), status: pending },
            })
          : []),
        ...(precatorioIds.length > 0
          ? await analysisRepository.find({
              where: { precatorioId: In(precatorioIds), status: pending },
            })
          : []),
        // Documento na pasta do precatório do NEGÓCIO: a análise pode não ter
        // o precatório (ele foi ligado ao negócio depois)
        ...(precatorioIds.length > 0
          ? await this.findPendingAnalysesOfDeals(
              analysisRepository,
              (
                await dealRepository.find({
                  where: { precatorioId: In(precatorioIds) },
                })
              ).map((deal) => deal.id),
            )
          : []),
      ];
      const unique = [
        ...new Map(found.map((analysis) => [analysis.id, analysis])).values(),
      ];
      const candidates: PrecaturJuridicoAnalysis[] = [];

      for (const analysis of unique) {
        if (!isDefined(analysis.negociacaoId)) {
          continue;
        }

        const latest = await this.findLatestAnalysis(analysisRepository, {
          negociacaoId: analysis.negociacaoId,
        });
        const deal = await dealRepository.findOne({
          where: { id: analysis.negociacaoId },
        });

        if (latest?.id === analysis.id && deal?.aceite === true) {
          candidates.push(analysis);
        }
      }

      return candidates;
    });
  }

  private async findPendingAnalysesOfDeals(
    analysisRepository: Awaited<
      ReturnType<PrecaturJuridicoService['getAnalysisRepository']>
    >,
    dealIds: string[],
  ) {
    return dealIds.length > 0
      ? analysisRepository.find({
          where: {
            negociacaoId: In(dealIds),
            status: PRECATUR_JURIDICO_ANALYSIS_STATUS.PRE_ANALYSIS_DONE,
          },
        })
      : [];
  }

  // Aceite marcado com a análise ainda antes da pré-análise finalizada: o
  // closer fica sabendo que a Due começa sozinha depois (antes o aceite era
  // recusado com essa explicação)
  private async notifyAcceptanceWaitingPreAnalysis(
    workspaceId: string,
    dealIds: string[],
    actorMemberId?: string | null,
  ) {
    await this.inWorkspace(workspaceId, actorMemberId, async () => {
      const analysisRepository = await this.getAnalysisRepository(workspaceId);

      for (const dealId of dealIds) {
        const analysis = await this.findLatestAnalysis(analysisRepository, {
          negociacaoId: dealId,
        });

        if (
          analysis?.status === PRECATUR_JURIDICO_ANALYSIS_STATUS.PENDING ||
          analysis?.status === PRECATUR_JURIDICO_ANALYSIS_STATUS.CREDIT_RIGHT
        ) {
          await this.notifyCloser(
            workspaceId,
            dealId,
            'o aceite foi registrado. A Due começa sozinha quando o jurídico finalizar a pré-análise e os documentos da Due estiverem anexados.',
          );
        }
      }
    });
  }

  // null = pode ir para a Due; senão, o que falta (texto da regra de etapa)
  private async getDueMissingItems(
    workspaceId: string,
    analysisId: string,
  ): Promise<string | null> {
    try {
      await this.precaturStageRuleValidatorService.validateStageChange({
        authContext: buildSystemAuthContext(workspaceId),
        objectName: PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
        recordIds: [analysisId],
        data: {
          [PRECATUR_JURIDICO_ANALYSIS_STAGE_FIELD_NAME]:
            PRECATUR_JURIDICO_ANALYSIS_STATUS.DUE,
        },
      });

      return null;
    } catch (error) {
      if (error instanceof CommonQueryRunnerException) {
        const separator = error.message.indexOf(': ');

        return separator >= 0 ? error.message.slice(separator + 2) : '';
      }

      throw error;
    }
  }

  // A análise vai para a Due e o aviso sai UMA vez, no bate-papo do negócio,
  // mencionando o advogado responsável e o closer
  private async moveAnalysisToDue(
    workspaceId: string,
    analysis: PrecaturJuridicoAnalysis,
    actorMemberId?: string | null,
  ) {
    const dealId = analysis.negociacaoId;

    if (!isDefined(dealId)) {
      return;
    }

    await this.inWorkspace(workspaceId, actorMemberId, async (actor) => {
      const dealRepository = await this.getDealRepository(workspaceId);
      const analysisRepository = await this.getAnalysisRepository(workspaceId);

      // Relida: outra automação pode ter mexido nela nesse meio-tempo
      const current = await analysisRepository.findOne({
        where: { id: analysis.id },
      });

      if (
        current?.status !== PRECATUR_JURIDICO_ANALYSIS_STATUS.PRE_ANALYSIS_DONE
      ) {
        return;
      }

      // Só move quem ainda está na Pré-análise finalizada: dois gatilhos ao
      // mesmo tempo (os dois últimos documentos, ou aceite + documento) não
      // movem nem avisam duas vezes
      const moved = await analysisRepository.update(
        {
          id: analysis.id,
          status: PRECATUR_JURIDICO_ANALYSIS_STATUS.PRE_ANALYSIS_DONE,
        },
        { status: PRECATUR_JURIDICO_ANALYSIS_STATUS.DUE, updatedBy: actor },
      );

      if (moved?.affected === 0) {
        return;
      }
      await dealRepository.update(
        { id: dealId },
        {
          decisaoJuridica: getPrecaturJuridicoDecision(
            PRECATUR_JURIDICO_ANALYSIS_STATUS.DUE,
          ),
          updatedBy: actor,
        },
      );

      const deal = await dealRepository.findOne({ where: { id: dealId } });
      const lawyers = isDefined(current.advogadoResponsavelId)
        ? await this.findMembers(workspaceId, current.advogadoResponsavelId)
        : [];
      const closers = isDefined(deal?.responsavelComercialId)
        ? await this.findMembers(workspaceId, deal.responsavelComercialId)
        : [];
      const mentionedMembers = [...lawyers, ...closers].filter(
        (member, index, all) =>
          all.findIndex((other) => other.id === member.id) === index,
      );

      await this.precaturChatSystemMessageService.post({
        workspaceId,
        targetObjectNameSingular: PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
        targetRecordId: dealId,
        targetRecordLabel: deal?.name ?? current.name ?? 'Negociação',
        mentionedMembers,
        text: `a proposta foi aceita e os documentos da Due estão completos. A análise foi movida para a Due e está liberada para o jurídico.${lawyers.length === 0 ? ' Ainda não há advogado responsável definido na análise.' : ''}`,
      });
    });
  }

  // Vinda de "Direito creditório" porque o crédito virou precatório: o mesmo
  // aviso conta isso, com o valor atualizado do direito creditório (é o único
  // aviso do caso). Movida à mão pelo jurídico, sai o aviso normal.
  private async notifyPreAnalysisDone(
    workspaceId: string,
    dealId: string,
    analysisId: string,
    cameFromCreditRight: boolean,
    // O negócio acabou de ir para a etapa "Pré-análise finalizada"
    movedToPreAnalysisDoneStage = false,
  ) {
    const dealRepository = await this.getDealRepository(workspaceId);
    const analysisRepository = await this.getAnalysisRepository(workspaceId);

    const deal = await dealRepository.findOne({ where: { id: dealId } });
    const analysis = await analysisRepository.findOne({
      where: { id: analysisId },
    });

    if (!isDefined(deal) || !isDefined(analysis)) {
      return;
    }

    const creditRight = cameFromCreditRight
      ? await this.findCreditRightThatBecamePrecatorio(workspaceId, analysisId)
      : null;
    const members = isDefined(deal.responsavelComercialId)
      ? await this.findMembers(workspaceId, deal.responsavelComercialId)
      : [];
    const updatedValue =
      formatPrecaturCurrency(analysis.calculoAtualizadoValor) ??
      (isDefined(creditRight)
        ? formatPrecaturCurrency(
            creditRight[PRECATUR_DIREITO_CREDITORIO.updatedValueFieldName] as
              | PrecaturCurrencyValue
              | undefined,
          )
        : undefined);
    const discount = analysis.desagioAplicado;

    await this.precaturChatSystemMessageService.post({
      workspaceId,
      targetObjectNameSingular: PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
      targetRecordId: deal.id,
      targetRecordLabel: deal.name ?? 'Negociação',
      mentionedMembers: members,
      text: `${isDefined(creditRight) ? 'o direito creditório virou precatório e a pré-análise foi retomada e finalizada' : 'a pré-análise foi finalizada'}${isDefined(updatedValue) ? `: valor atualizado de ${updatedValue}` : ''}${isDefined(discount) ? `${isDefined(updatedValue) ? ' e' : ':'} deságio de ${Number(discount).toLocaleString('pt-BR')}%` : ''}. ${movedToPreAnalysisDoneStage ? 'O negócio foi movido para Pré-análise finalizada e' : 'O negócio'} está liberado para a proposta.`,
    });
  }

  // Workspace sem o chat ativado (sem o objeto de mensagens) só registra
  private async moveAnalysisChatToDeal(
    workspaceId: string,
    analysisId: string,
    dealId: string,
    dealName: string | null,
  ) {
    try {
      const messageRepository =
        await this.globalWorkspaceOrmManager.getRepository<
          Record<string, unknown> & { id: string }
        >(workspaceId, PRECATUR_CHAT_MESSAGE_OBJECT_NAME, {
          shouldBypassPermissionChecks: true,
        });

      await messageRepository.update(
        {
          targetObjectNameSingular: PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
          targetRecordId: analysisId,
        },
        {
          targetObjectNameSingular: PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
          targetRecordId: dealId,
          ...(isDefined(dealName) ? { targetRecordLabel: dealName } : {}),
        },
      );
    } catch (error) {
      this.logger.warn(
        `Conversa da análise ${analysisId} não levada para a negociação ${dealId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  private async findCreditRightThatBecamePrecatorio(
    workspaceId: string,
    analysisId: string,
  ): Promise<Record<string, unknown> | null> {
    const creditRightRepository =
      await this.globalWorkspaceOrmManager.getRepository<
        Record<string, unknown> & { id: string }
      >(workspaceId, PRECATUR_DIREITO_CREDITORIO.objectName, {
        shouldBypassPermissionChecks: true,
      });

    return creditRightRepository.findOne({
      where: {
        analiseJuridicaId: analysisId,
        [PRECATUR_DIREITO_CREDITORIO.stageFieldName]:
          PRECATUR_DIREITO_CREDITORIO.becamePrecatorioStage,
      },
    });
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

  private async findLatestAnalysis(
    analysisRepository: Awaited<
      ReturnType<PrecaturJuridicoService['getAnalysisRepository']>
    >,
    where: Record<string, unknown>,
  ): Promise<PrecaturJuridicoAnalysis | null> {
    const [analysis] = await analysisRepository.find({
      where,
      order: { createdAt: 'DESC' },
      take: 1,
    });

    return analysis ?? null;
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

  // Grava em nome de quem disparou a automação: o histórico mostra a pessoa
  // (não "Sistema") e o "Atualizado por" do registro também. Sem ninguém por
  // trás (API, rotina), fica o Sistema.
  private inWorkspace<T>(
    workspaceId: string,
    actorMemberId: string | null | undefined,
    callback: (actor: PrecaturActor) => Promise<T>,
  ) {
    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      async () => callback(await this.findActor(workspaceId, actorMemberId)),
      buildPrecaturActorAuthContext(workspaceId, actorMemberId),
    );
  }

  private async findActor(
    workspaceId: string,
    actorMemberId: string | null | undefined,
  ): Promise<PrecaturActor> {
    if (!isDefined(actorMemberId)) {
      return buildPrecaturActor(null);
    }

    const [member] = await this.findMembers(workspaceId, actorMemberId);

    return buildPrecaturActor(member ?? null);
  }
}
