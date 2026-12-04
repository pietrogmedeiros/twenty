import { Injectable, Logger } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';
import { IsNull } from 'typeorm';

import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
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
  PRECATUR_JURIDICO_ANALYSIS_STATUS,
  PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
  PRECATUR_JURIDICO_DEAL_REJECTED_STAGE_VALUE,
  PRECATUR_JURIDICO_DECISION,
} from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';
import {
  type PrecaturJuridicoAnalysis,
  type PrecaturJuridicoDeal,
} from 'src/modules/precatur-juridico/types/precatur-juridico.types';
import { buildPrecaturJuridicoSystemActor } from 'src/modules/precatur-juridico/utils/build-precatur-juridico-system-actor.util';
import { getPrecaturJuridicoDecision } from 'src/modules/precatur-juridico/utils/get-precatur-juridico-decision.util';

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
  ) {}

  // Negócio entrou em "Jurídico": abre (ou reaproveita) a Análise Jurídica
  // ligada a ele. Reprovada antes volta para a Pré-análise; aprovada continua valendo.
  async mirrorDealToJuridico(workspaceId: string, dealId: string) {
    await this.inWorkspace(workspaceId, async () => {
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
          { negociacaoId: dealId, status: analysisStatus },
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
          ...buildPrecaturJuridicoSystemActor(),
          name: deal.name,
          status: analysisStatus,
          negociacaoId: dealId,
          precatorioId: deal.precatorioId,
        });
      }

      await dealRepository.update(
        { id: dealId },
        { decisaoJuridica: getPrecaturJuridicoDecision(analysisStatus) },
      );

      // Gravado à parte: workspace ainda sem o campo "Advogado jurídico" na
      // negociação não pode perder o espelho da decisão acima
      if (isDefined(analysis)) {
        await this.updateDealLawyer(
          dealRepository,
          dealId,
          analysis.advogadoResponsavelId ?? null,
        );
      }
    });
  }

  // Advogado responsável da análise mudou: o negócio mostra o mesmo advogado
  async syncLawyerToDeal(
    workspaceId: string,
    dealId: string,
    lawyerId: string | null,
  ) {
    await this.inWorkspace(workspaceId, async () => {
      const dealRepository = await this.getDealRepository(workspaceId);

      await this.updateDealLawyer(dealRepository, dealId, lawyerId);
    });
  }

  // Sem o campo no workspace (metadados ainda não aplicados), só registra
  private async updateDealLawyer(
    dealRepository: Awaited<
      ReturnType<PrecaturJuridicoService['getDealRepository']>
    >,
    dealId: string,
    lawyerId: string | null,
  ) {
    try {
      await dealRepository.update(
        { id: dealId },
        { advogadoJuridicoId: lawyerId },
      );
    } catch (error) {
      this.logger.warn(
        `Advogado jurídico não copiado para a negociação ${dealId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }

  // Status da análise mudou: reflete a decisão no negócio e, se reprovada,
  // manda o negócio para "Perdido". Pré-análise finalizada avisa o closer de
  // que a proposta está liberada (com valor atualizado e deságio).
  async syncDecisionToDeal(
    workspaceId: string,
    dealId: string,
    analysisStatus: string | null,
    analysisId?: string,
    previousAnalysisStatus?: string | null,
  ) {
    await this.inWorkspace(workspaceId, async () => {
      const dealRepository = await this.getDealRepository(workspaceId);
      const decision = getPrecaturJuridicoDecision(analysisStatus);

      await dealRepository.update(
        { id: dealId },
        decision === PRECATUR_JURIDICO_DECISION.REJECTED
          ? {
              decisaoJuridica: decision,
              status: PRECATUR_JURIDICO_DEAL_REJECTED_STAGE_VALUE,
            }
          : { decisaoJuridica: decision },
      );

      if (
        decision === PRECATUR_JURIDICO_DECISION.PRE_ANALYSIS_DONE &&
        isDefined(analysisId)
      ) {
        await this.notifyPreAnalysisDone(
          workspaceId,
          dealId,
          analysisId,
          previousAnalysisStatus ===
            PRECATUR_JURIDICO_ANALYSIS_STATUS.CREDIT_RIGHT,
        );
      }

      const finalDecisionText = isDefined(decision)
        ? FINAL_DECISION_NOTICES[decision]
        : undefined;

      if (isDefined(finalDecisionText)) {
        await this.notifyCloser(workspaceId, dealId, finalDecisionText);
      }
    });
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

  // Comercial marcou o aceite da proposta: a análise que estava com a
  // pré-análise finalizada vai para a Due e o aviso sai UMA vez, no bate-papo
  // do negócio (a conversa única do caso), mencionando o advogado responsável
  // e o closer. Em qualquer outra etapa não mexe em nada. O avanço é
  // automático, então não passa pela regra de documentos da Due (os documentos
  // continuam exigidos para aprovar).
  async startDueOnProposalAccepted(workspaceId: string, dealId: string) {
    await this.inWorkspace(workspaceId, async () => {
      const dealRepository = await this.getDealRepository(workspaceId);
      const analysisRepository = await this.getAnalysisRepository(workspaceId);

      const analysis = await this.findLatestAnalysis(analysisRepository, {
        negociacaoId: dealId,
      });

      if (
        !isDefined(analysis) ||
        analysis.status !== PRECATUR_JURIDICO_ANALYSIS_STATUS.PRE_ANALYSIS_DONE
      ) {
        return;
      }

      await analysisRepository.update(
        { id: analysis.id },
        { status: PRECATUR_JURIDICO_ANALYSIS_STATUS.DUE },
      );
      await dealRepository.update(
        { id: dealId },
        {
          decisaoJuridica: getPrecaturJuridicoDecision(
            PRECATUR_JURIDICO_ANALYSIS_STATUS.DUE,
          ),
        },
      );

      const deal = await dealRepository.findOne({ where: { id: dealId } });
      const lawyers = isDefined(analysis.advogadoResponsavelId)
        ? await this.findMembers(workspaceId, analysis.advogadoResponsavelId)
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
        targetRecordLabel: deal?.name ?? analysis.name ?? 'Negociação',
        mentionedMembers,
        text: `a proposta foi aceita pelo cedente. A análise foi movida para a Due e está liberada para o jurídico.${lawyers.length === 0 ? ' Ainda não há advogado responsável definido na análise.' : ''}`,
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
      text: `${isDefined(creditRight) ? 'o direito creditório virou precatório e a pré-análise foi retomada e finalizada' : 'a pré-análise foi finalizada'}${isDefined(updatedValue) ? `: valor atualizado de ${updatedValue}` : ''}${isDefined(discount) ? `${isDefined(updatedValue) ? ' e' : ':'} deságio de ${Number(discount).toLocaleString('pt-BR')}%` : ''}. O negócio está liberado para a proposta.`,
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

  private inWorkspace<T>(workspaceId: string, callback: () => Promise<T>) {
    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      callback,
      buildSystemAuthContext(workspaceId),
    );
  }
}
