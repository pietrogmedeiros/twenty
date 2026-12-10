import { Injectable } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { PrecaturChatSystemMessageService } from 'src/modules/precatur-chat/services/precatur-chat-system-message.service';
import {
  getPrecaturChatMemberDisplayName,
  type PrecaturChatMentionedMember,
} from 'src/modules/precatur-chat/utils/build-precatur-chat-system-message.util';
import { PRECATUR_DOCUMENT_REMINDER } from 'src/modules/precatur-document-reminders/constants/precatur-document-reminder.constants';
import { getPrecaturDocumentReminderAction } from 'src/modules/precatur-document-reminders/utils/get-precatur-document-reminder-action.util';
import {
  getPrecaturMissingDocumentsByStage,
  type PrecaturRuleItemsByStage,
} from 'src/modules/precatur-document-reminders/utils/get-precatur-missing-documents-by-stage.util';
import { getPrecaturSettingWorkspaceMemberId } from 'src/modules/precatur-document-reminders/utils/get-precatur-setting-workspace-member-id.util';
import { PrecaturDocumentFolderService } from 'src/modules/precatur-documents/services/precatur-document-folder.service';

type AnalysisRecord = {
  id: string;
  name: string | null;
  status: string | null;
  negociacaoId: string | null;
  precatorioId: string | null;
  cobrancaDocumentos: string | null;
  cobrancaDocumentosEnviadas: number | null;
  cobrancaDocumentosUltimaEm: string | null;
  createdAt?: string;
};

type DealRecord = {
  id: string;
  name: string | null;
  responsavelComercialId: string | null;
  aceite?: boolean | null;
};

const { status, stopStages, pausedStages } = PRECATUR_DOCUMENT_REMINDER;

const isStopStage = (analysis: AnalysisRecord) =>
  stopStages.includes(analysis.status ?? '');

const isPausedStage = (analysis: AnalysisRecord) =>
  pausedStages.includes(analysis.status ?? '');

const hasAcceptance = (deal: DealRecord | null | undefined) =>
  deal?.[PRECATUR_DOCUMENT_REMINDER.acceptanceFieldName] === true;

// "Hoje" no fuso de Brasília, no formato do campo DATE
const getTodayInBrazil = (now: Date) =>
  new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo' }).format(
    now,
  );

@Injectable()
export class PrecaturDocumentReminderService {
  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly precaturDocumentFolderService: PrecaturDocumentFolderService,
    private readonly precaturChatSystemMessageService: PrecaturChatSystemMessageService,
  ) {}

  // Aceite do negócio virou "Sim": (re)começa a contagem na análise mais
  // recente de cada negócio. Se os documentos já estiverem na pasta, o cron
  // encerra sem mandar nada.
  async startForAcceptedDeals(workspaceId: string, dealIds: string[]) {
    if (dealIds.length === 0) {
      return;
    }

    await this.inWorkspace(workspaceId, async () => {
      const analysisRepository = await this.getAnalysisRepository(workspaceId);
      const dealRepository = await this.getDealRepository(workspaceId);
      const deals = await dealRepository.find({
        where: { id: In([...new Set(dealIds)]) },
      });
      const toStart: AnalysisRecord[] = [];

      for (const deal of deals.filter(hasAcceptance)) {
        const latest = await this.findLatestAnalysis(
          analysisRepository,
          deal.id,
        );

        if (
          isDefined(latest) &&
          !isStopStage(latest) &&
          !isPausedStage(latest)
        ) {
          toStart.push(latest);
        }
      }

      await this.activate(analysisRepository, toStart);
    });
  }

  // Análise criada ou ligada a um negócio: se o negócio já tem o aceite (ele é
  // livre e pode vir antes do Jurídico), a cobrança começa na hora
  async startIfDealAccepted(workspaceId: string, analysisIds: string[]) {
    if (analysisIds.length === 0) {
      return;
    }

    await this.inWorkspace(workspaceId, async () => {
      const analysisRepository = await this.getAnalysisRepository(workspaceId);
      const analyses = await analysisRepository.find({
        where: { id: In([...new Set(analysisIds)]) },
      });
      const dealById = await this.getDealsById(workspaceId, analyses);
      const toStart: AnalysisRecord[] = [];

      for (const analysis of analyses) {
        if (
          !isDefined(analysis.negociacaoId) ||
          isStopStage(analysis) ||
          isPausedStage(analysis) ||
          analysis.cobrancaDocumentos === status.active ||
          !hasAcceptance(dealById.get(analysis.negociacaoId))
        ) {
          continue;
        }

        const latest = await this.findLatestAnalysis(
          analysisRepository,
          analysis.negociacaoId,
        );

        if (latest?.id === analysis.id) {
          toStart.push(analysis);
        }
      }

      await this.activate(analysisRepository, toStart);
    });
  }

  // Liga a cobrança e para a de outras análises do mesmo negócio (negócio que
  // voltou ao Jurídico ganha análise nova): uma cobrança por negócio
  private async activate(
    analysisRepository: Awaited<
      ReturnType<PrecaturDocumentReminderService['getAnalysisRepository']>
    >,
    analyses: AnalysisRecord[],
  ) {
    if (analyses.length === 0) {
      return;
    }

    const analysisIds = analyses.map((analysis) => analysis.id);
    const dealIds = [
      ...new Set(analyses.map((analysis) => analysis.negociacaoId)),
    ].filter(isDefined);

    if (dealIds.length > 0) {
      const others = (
        await analysisRepository.find({
          where: {
            negociacaoId: In(dealIds),
            cobrancaDocumentos: status.active,
          },
        })
      ).filter((analysis) => !analysisIds.includes(analysis.id));

      if (others.length > 0) {
        await analysisRepository.update(
          { id: In(others.map((analysis) => analysis.id)) },
          { cobrancaDocumentos: null },
        );
      }
    }

    await analysisRepository.update(
      { id: In(analysisIds) },
      {
        cobrancaDocumentos: status.active,
        cobrancaDocumentosEnviadas: 0,
        cobrancaDocumentosUltimaEm: null,
      },
    );
  }

  private async findLatestAnalysis(
    analysisRepository: Awaited<
      ReturnType<PrecaturDocumentReminderService['getAnalysisRepository']>
    >,
    dealId: string,
  ): Promise<AnalysisRecord | null> {
    const [analysis] = await analysisRepository.find({
      where: { negociacaoId: dealId },
      order: { createdAt: 'DESC' },
      take: 1,
    });

    return analysis ?? null;
  }

  // Workspace sem os campos da cobrança lança erro e o cron só registra e segue
  async processReminders(workspaceId: string, now = new Date()) {
    const today = getTodayInBrazil(now);

    await this.inWorkspace(workspaceId, async () => {
      const analysisRepository = await this.getAnalysisRepository(workspaceId);
      const analyses = await analysisRepository.find({
        where: { cobrancaDocumentos: status.active },
      });

      if (analyses.length === 0) {
        return;
      }

      const folderContext =
        await this.precaturDocumentFolderService.getFolderContext(
          workspaceId,
          PRECATUR_DOCUMENT_REMINDER.analysisObjectName,
        );

      if (!isDefined(folderContext)) {
        return;
      }

      const ruleItemsByStage = await this.getRuleItemsByStage(workspaceId);
      const typesByRecordId =
        await this.precaturDocumentFolderService.getDocumentTypesForAnalyses({
          workspaceId,
          analyses: analyses as unknown as (Record<string, unknown> & {
            id: string;
            negociacaoId?: string | null;
          })[],
          analysisFolderContext: folderContext,
        });
      // Estado civil da negociação: decide se a certidão de casamento é cobrada
      // e Nº de precatório: decide se o processo é cobrado (direito creditório)
      const recordByAnalysisId = new Map(
        (
          await this.precaturDocumentFolderService.withPrecatorioNumber({
            workspaceId,
            records:
              await this.precaturDocumentFolderService.withDealCivilStatus({
                workspaceId,
                records: analyses as unknown as (Record<string, unknown> & {
                  id: string;
                })[],
              }),
          })
        ).map((record) => [record.id, record]),
      );
      const dealById = await this.getDealsById(workspaceId, analyses);
      const memberById = await this.getMembersById(workspaceId, [
        ...dealById.values(),
      ]);
      const manager = await this.getManager(workspaceId);

      for (const analysis of analyses) {
        const deal = isDefined(analysis.negociacaoId)
          ? dealById.get(analysis.negociacaoId)
          : undefined;

        // Sem aceite (desmarcado, ou cobrança antiga ligada pela Pré Análise)
        // ou negócio perdido no comercial: a cobrança fica parada, sem
        // mensagem, e volta com o aceite ou com a recuperação do negócio
        if (
          !isStopStage(analysis) &&
          (isPausedStage(analysis) || !hasAcceptance(deal))
        ) {
          await analysisRepository.update(
            { id: analysis.id },
            { cobrancaDocumentos: null },
          );
          continue;
        }

        const missingByStage = getPrecaturMissingDocumentsByStage({
          ruleItemsByStage,
          record:
            recordByAnalysisId.get(analysis.id) ??
            (analysis as unknown as Record<string, unknown>),
          presentDocumentTypes: typesByRecordId.get(analysis.id) ?? new Set(),
          documentTypeLabelByValue: folderContext.documentTypeLabelByValue,
        });
        const missing = missingByStage.flatMap((group) => group.missing);
        const sentCount = analysis.cobrancaDocumentosEnviadas ?? 0;
        const action = getPrecaturDocumentReminderAction({
          isStopped: isStopStage(analysis),
          missingCount: missing.length,
          sentCount,
          lastSentOn: analysis.cobrancaDocumentosUltimaEm,
          today,
          maxReminders: PRECATUR_DOCUMENT_REMINDER.maxReminders,
        });

        if (action === 'WAIT') {
          continue;
        }

        if (action === 'RESOLVE' || action === 'CLOSE') {
          await analysisRepository.update(
            { id: analysis.id },
            {
              cobrancaDocumentos:
                action === 'RESOLVE' ? status.resolved : status.closed,
            },
          );
          continue;
        }

        const responsible = isDefined(deal?.responsavelComercialId)
          ? memberById.get(deal.responsavelComercialId)
          : undefined;
        const label = deal?.name ?? analysis.name ?? 'Análise Jurídica';
        const missingText = missingByStage
          .map((group) => `${group.missing.join(', ')} (para ${group.label})`)
          .join('; ');

        // Cobrança fica no bate-papo do negócio (é o comercial quem junta os
        // documentos); sem negócio, no da própria análise
        const target = isDefined(deal)
          ? { objectName: 'negociacao', recordId: deal.id }
          : {
              objectName: PRECATUR_DOCUMENT_REMINDER.analysisObjectName,
              recordId: analysis.id,
            };

        if (action === 'REMIND') {
          await this.precaturChatSystemMessageService.post({
            workspaceId,
            targetObjectNameSingular: target.objectName,
            targetRecordId: target.recordId,
            targetRecordLabel: label,
            mentionedMembers: isDefined(responsible) ? [responsible] : [],
            text: `faltam documentos na pasta do precatório de "${label}": ${missingText}. Anexe na aba Arquivos (cobrança ${sentCount + 1} de ${PRECATUR_DOCUMENT_REMINDER.maxReminders}).`,
          });

          await analysisRepository.update(
            { id: analysis.id },
            {
              cobrancaDocumentosEnviadas: sentCount + 1,
              cobrancaDocumentosUltimaEm: today,
            },
          );
          continue;
        }

        await this.precaturChatSystemMessageService.post({
          workspaceId,
          targetObjectNameSingular: target.objectName,
          targetRecordId: target.recordId,
          targetRecordLabel: label,
          mentionedMembers: isDefined(manager) ? [manager] : [],
          text: `os documentos de "${label}" seguem pendentes depois de ${PRECATUR_DOCUMENT_REMINDER.maxReminders} dias úteis de cobrança: ${missingText}. Responsável comercial: ${isDefined(responsible) ? getPrecaturChatMemberDisplayName(responsible) : 'não definido'}.`,
        });

        await analysisRepository.update(
          { id: analysis.id },
          {
            cobrancaDocumentos: status.escalated,
            cobrancaDocumentosUltimaEm: today,
          },
        );
      }
    });
  }

  // Documentos exigidos pelas regras da Due e da Análise definitiva (ajustáveis
  // na tela de regras), sem os que o jurídico mesmo produz
  private async getRuleItemsByStage(
    workspaceId: string,
  ): Promise<PrecaturRuleItemsByStage> {
    const result: PrecaturRuleItemsByStage = [];

    for (const {
      stage,
      label,
      fallbackItems,
    } of PRECATUR_DOCUMENT_REMINDER.ruleStages) {
      const ruleItems =
        await this.precaturDocumentFolderService.getRequiredDocumentRuleItems({
          workspaceId,
          objectName: PRECATUR_DOCUMENT_REMINDER.analysisObjectName,
          stageFieldName: PRECATUR_DOCUMENT_REMINDER.stageFieldName,
          stageValue: stage,
        });

      // O padrão só vale para etapa sem nenhum documento na regra: se a regra
      // só tem o que o jurídico produz, não há nada a cobrar do comercial
      result.push({
        label,
        items:
          ruleItems.length > 0
            ? ruleItems.filter(
                (item) =>
                  !PRECATUR_DOCUMENT_REMINDER.ignoredRuleItems.includes(item),
              )
            : [...fallbackItems],
      });
    }

    return result;
  }

  private async getDealsById(workspaceId: string, analyses: AnalysisRecord[]) {
    const dealIds = [
      ...new Set(analyses.map((analysis) => analysis.negociacaoId)),
    ].filter(isDefined);

    if (dealIds.length === 0) {
      return new Map<string, DealRecord>();
    }

    const dealRepository = await this.getDealRepository(workspaceId);
    const deals = await dealRepository.find({ where: { id: In(dealIds) } });

    return new Map(deals.map((deal) => [deal.id, deal]));
  }

  private getDealRepository(workspaceId: string) {
    return this.globalWorkspaceOrmManager.getRepository<DealRecord>(
      workspaceId,
      PRECATUR_DOCUMENT_REMINDER.dealObjectName,
      { shouldBypassPermissionChecks: true },
    );
  }

  private async getMembersById(workspaceId: string, deals: DealRecord[]) {
    const memberIds = [
      ...new Set(deals.map((deal) => deal.responsavelComercialId)),
    ].filter(isDefined);

    if (memberIds.length === 0) {
      return new Map<string, PrecaturChatMentionedMember>();
    }

    const memberRepository = await this.getMemberRepository(workspaceId);
    const members = await memberRepository.find({
      where: { id: In(memberIds) },
    });

    return new Map(members.map((member) => [member.id, member]));
  }

  // Gestor comercial: escolhido em Configurações → Regras de etapa
  // (objeto configuracaoPrecatur, valor { workspaceMemberId })
  private async getManager(workspaceId: string) {
    const settingRepository =
      await this.globalWorkspaceOrmManager.getRepository<{
        id: string;
        chave: string | null;
        valor: unknown;
        updatedAt: string;
      }>(workspaceId, PRECATUR_DOCUMENT_REMINDER.settingsObjectName, {
        shouldBypassPermissionChecks: true,
      });
    // Vale a gravação mais recente (a tela usa a mesma ordem)
    const setting = await settingRepository.findOne({
      where: { chave: PRECATUR_DOCUMENT_REMINDER.managerSettingKey },
      order: { updatedAt: 'DESC' },
    });
    const managerId = getPrecaturSettingWorkspaceMemberId(setting?.valor);

    if (!isDefined(managerId)) {
      return null;
    }

    const memberRepository = await this.getMemberRepository(workspaceId);

    return (
      (await memberRepository.findOne({ where: { id: managerId } })) ?? null
    );
  }

  private getMemberRepository(workspaceId: string) {
    return this.globalWorkspaceOrmManager.getRepository<
      PrecaturChatMentionedMember & Record<string, unknown>
    >(workspaceId, 'workspaceMember', { shouldBypassPermissionChecks: true });
  }

  private getAnalysisRepository(workspaceId: string) {
    return this.globalWorkspaceOrmManager.getRepository<AnalysisRecord>(
      workspaceId,
      PRECATUR_DOCUMENT_REMINDER.analysisObjectName,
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
