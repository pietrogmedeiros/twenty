import { Injectable, Logger } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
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

      for (const { analysisId, change } of changes) {
        const analysis = analysisById.get(analysisId);

        // Sem negócio não há closer para avisar
        if (!isDefined(analysis) || !isDefined(analysis.negociacaoId)) {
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

          const [closer, lawyer] = await Promise.all([
            this.findMember(workspaceId, deal.responsavelComercialId),
            this.findMember(workspaceId, analysis.advogadoResponsavelId),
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
