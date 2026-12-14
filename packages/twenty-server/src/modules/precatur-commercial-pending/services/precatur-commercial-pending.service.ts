import { Injectable, Logger } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { type WorkspaceRepository } from 'src/engine/twenty-orm/repository/workspace.repository';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { PrecaturChatSystemMessageService } from 'src/modules/precatur-chat/services/precatur-chat-system-message.service';
import {
  getPrecaturChatMemberDisplayName,
  type PrecaturChatMentionedMember,
} from 'src/modules/precatur-chat/utils/build-precatur-chat-system-message.util';
import { PRECATUR_COMMERCIAL_PENDING_DETAILS_MAX_LENGTH } from 'src/modules/precatur-commercial-pending/constants/precatur-commercial-pending.constants';
import {
  buildPrecaturCommercialPendingMessage,
  toPrecaturCommercialPendingDetails,
  type PrecaturCommercialPendingChange,
} from 'src/modules/precatur-commercial-pending/utils/get-precatur-commercial-pending-changes.util';
import {
  PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
  PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
} from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';

type AnalysisRecord = {
  id: string;
  createdAt?: string;
  negociacaoId: string | null;
  advogadoResponsavelId: string | null;
  pendenciasProvidenciar?: unknown;
};

type DealRecord = {
  id: string;
  name: string | null;
  responsavelComercialId: string | null;
};

// Aviso ao closer no bate-papo do negócio quando o jurídico marca ou tira a
// tag "Pendência comercial" (a menção acende o sino do closer)
@Injectable()
export class PrecaturCommercialPendingService {
  private readonly logger = new Logger(PrecaturCommercialPendingService.name);

  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly precaturChatSystemMessageService: PrecaturChatSystemMessageService,
  ) {}

  async notify(
    workspaceId: string,
    changes: PrecaturCommercialPendingChange[],
  ) {
    if (changes.length === 0) {
      return;
    }

    await this.globalWorkspaceOrmManager.executeInWorkspaceContext(async () => {
      const analysisRepository = await this.getRepository<AnalysisRecord>(
        workspaceId,
        PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
      );
      const dealRepository = await this.getRepository<DealRecord>(
        workspaceId,
        PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
      );

      const analyses = await analysisRepository.find({
        where: { id: In(changes.map(({ analysisId }) => analysisId)) },
      });
      const analysisById = new Map(
        analyses.map((analysis) => [analysis.id, analysis]),
      );

      const latestAnalysisIdByDealId = await this.findLatestAnalysisIdByDealId(
        analysisRepository,
        analyses
          .map(({ negociacaoId }) => negociacaoId)
          .filter((dealId): dealId is string => isDefined(dealId)),
      );

      for (const { analysisId, change, actorMemberId } of changes) {
        const analysis = analysisById.get(analysisId);

        // Sem negócio não há closer para avisar
        if (!isDefined(analysis) || !isDefined(analysis.negociacaoId)) {
          continue;
        }

        // O negócio espelha só a análise mais recente: a tag numa análise
        // antiga não aparece no negócio, então também não avisa o closer
        if (
          latestAnalysisIdByDealId.get(analysis.negociacaoId) !== analysisId
        ) {
          continue;
        }

        // Um aviso com problema não impede os outros
        try {
          const deal = await dealRepository.findOne({
            where: { id: analysis.negociacaoId },
          });

          if (!isDefined(deal)) {
            continue;
          }

          // Nome de quem marcou/tirou a tag; sem autor (sistema), o advogado
          // responsável pela análise
          const [closer, lawyer] = await Promise.all([
            this.findMember(workspaceId, deal.responsavelComercialId),
            this.findMember(
              workspaceId,
              actorMemberId ?? analysis.advogadoResponsavelId,
            ),
          ]);

          await this.precaturChatSystemMessageService.post({
            workspaceId,
            targetObjectNameSingular: PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
            targetRecordId: deal.id,
            targetRecordLabel: deal.name ?? 'Negociação',
            mentionedMembers: isDefined(closer) ? [closer] : [],
            text: buildPrecaturCommercialPendingMessage({
              change,
              lawyerName: isDefined(lawyer)
                ? getPrecaturChatMemberDisplayName(lawyer) || null
                : null,
              details:
                change === 'added'
                  ? toPrecaturCommercialPendingDetails(
                      analysis.pendenciasProvidenciar,
                      PRECATUR_COMMERCIAL_PENDING_DETAILS_MAX_LENGTH,
                    )
                  : null,
            }),
          });
        } catch (error) {
          this.logger.error(
            `Commercial pending: analysis ${analysisId} not notified (${error instanceof Error ? error.message : String(error)})`,
          );
        }
      }
    }, buildSystemAuthContext(workspaceId));
  }

  // Mesma ordem do espelho do Resumo da Negociação (precatur-deal-summary):
  // mais recente primeiro, empate pelo id; apagadas ficam de fora
  private async findLatestAnalysisIdByDealId(
    analysisRepository: WorkspaceRepository<AnalysisRecord>,
    dealIds: string[],
  ): Promise<Map<string, string>> {
    const latestAnalysisIdByDealId = new Map<string, string>();

    if (dealIds.length === 0) {
      return latestAnalysisIdByDealId;
    }

    const dealAnalyses = await analysisRepository.find({
      where: { negociacaoId: In([...new Set(dealIds)]) },
      order: { createdAt: 'DESC', id: 'DESC' },
    });

    for (const { id, negociacaoId } of dealAnalyses) {
      if (
        isDefined(negociacaoId) &&
        !latestAnalysisIdByDealId.has(negociacaoId)
      ) {
        latestAnalysisIdByDealId.set(negociacaoId, id);
      }
    }

    return latestAnalysisIdByDealId;
  }

  private async findMember(
    workspaceId: string,
    memberId: string | null,
  ): Promise<PrecaturChatMentionedMember | null> {
    if (!isDefined(memberId)) {
      return null;
    }

    const memberRepository =
      await this.getRepository<PrecaturChatMentionedMember>(
        workspaceId,
        'workspaceMember',
      );

    return memberRepository.findOne({ where: { id: memberId } });
  }

  private getRepository<T extends { id: string }>(
    workspaceId: string,
    objectName: string,
  ) {
    return this.globalWorkspaceOrmManager.getRepository<T>(
      workspaceId,
      objectName,
      { shouldBypassPermissionChecks: true },
    );
  }
}
