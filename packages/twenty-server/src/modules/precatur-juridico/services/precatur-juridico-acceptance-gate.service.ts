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
import { PRECATUR_CIVIL_STATUS_FIELD_NAME } from 'src/modules/precatur-documents/constants/precatur-documents.constants';
import { PrecaturDocumentFolderService } from 'src/modules/precatur-documents/services/precatur-document-folder.service';
import { getPrecaturMissingDocuments } from 'src/modules/precatur-documents/utils/get-precatur-missing-documents.util';
import {
  PRECATUR_JURIDICO_ACCEPTANCE_FALLBACK_DOCUMENT_ITEMS,
  PRECATUR_JURIDICO_ACCEPTANCE_PRE_ANALYSIS_STATUSES,
  PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
  PRECATUR_JURIDICO_ANALYSIS_STAGE_FIELD_NAME,
  PRECATUR_JURIDICO_ANALYSIS_STATUS,
  PRECATUR_JURIDICO_DEAL_ACCEPTANCE_FIELD_NAME,
  PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
} from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';
import {
  type PrecaturJuridicoAnalysis,
  type PrecaturJuridicoDeal,
} from 'src/modules/precatur-juridico/types/precatur-juridico.types';
import { getPrecaturJuridicoEffectiveAnalysisStatus } from 'src/modules/precatur-juridico/utils/get-precatur-juridico-decision.util';

// Precatur: o comercial só marca o "Aceite" da proposta com os documentos da
// Due já na pasta do precatório (hoje, o documento pessoal do cedente), porque
// o aceite abre a Due para o jurídico. Os documentos vêm da regra da etapa
// Due (Configurações → Regras de etapa).
@Injectable()
export class PrecaturJuridicoAcceptanceGateService {
  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly precaturDocumentFolderService: PrecaturDocumentFolderService,
  ) {}

  async validateAcceptance({
    authContext,
    recordIds,
    data,
  }: {
    authContext: WorkspaceAuthContext;
    recordIds: string[] | null;
    data: Record<string, unknown>;
  }): Promise<void> {
    if (data[PRECATUR_JURIDICO_DEAL_ACCEPTANCE_FIELD_NAME] !== true) {
      return;
    }

    if (!isDefined(recordIds)) {
      throw new CommonQueryRunnerException(
        'Marking the acceptance requires explicit record ids',
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Selecione os negócios para marcar o aceite.`,
        },
      );
    }

    const workspaceId = authContext.workspace.id;

    // Workspace sem pasta de documentos ativada: só os documentos deixam de
    // ser conferidos (o status da análise continua valendo)
    const folderContext =
      await this.precaturDocumentFolderService.getFolderContext(
        workspaceId,
        PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
      );

    await this.globalWorkspaceOrmManager.executeInWorkspaceContext(async () => {
      const dealRepository =
        await this.globalWorkspaceOrmManager.getRepository<PrecaturJuridicoDeal>(
          workspaceId,
          PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
          { shouldBypassPermissionChecks: true },
        );
      const analysisRepository =
        await this.globalWorkspaceOrmManager.getRepository<PrecaturJuridicoAnalysis>(
          workspaceId,
          PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
          { shouldBypassPermissionChecks: true },
        );

      const deals = (
        await dealRepository.find({ where: { id: In(recordIds) } })
      ).filter((deal) => deal.aceite !== true);

      if (deals.length === 0) {
        return;
      }

      const analyses = await analysisRepository.find({
        where: { negociacaoId: In(deals.map((deal) => deal.id)) },
        order: { createdAt: 'DESC' },
      });

      const requiredItems = isDefined(folderContext)
        ? await this.precaturDocumentFolderService.getRequiredDocumentRuleItems(
            {
              workspaceId,
              objectName: PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
              stageFieldName: PRECATUR_JURIDICO_ANALYSIS_STAGE_FIELD_NAME,
              stageValue: PRECATUR_JURIDICO_ANALYSIS_STATUS.DUE,
            },
          )
        : [];
      const ruleItems =
        requiredItems.length > 0
          ? requiredItems
          : [...PRECATUR_JURIDICO_ACCEPTANCE_FALLBACK_DOCUMENT_ITEMS];
      // Estado civil enviado junto com o aceite vale no lugar do gravado
      const civilStatusInUpdate = Object.prototype.hasOwnProperty.call(
        data,
        PRECATUR_CIVIL_STATUS_FIELD_NAME,
      )
        ? {
            [PRECATUR_CIVIL_STATUS_FIELD_NAME]:
              data[PRECATUR_CIVIL_STATUS_FIELD_NAME],
          }
        : {};

      for (const deal of deals) {
        const analysis = analyses.find(
          (candidate) => candidate.negociacaoId === deal.id,
        );

        // Sem análise não há Due para abrir
        if (!isDefined(analysis)) {
          continue;
        }

        const analysisStatus =
          getPrecaturJuridicoEffectiveAnalysisStatus(analysis);

        if (
          !isDefined(analysisStatus) ||
          PRECATUR_JURIDICO_ACCEPTANCE_PRE_ANALYSIS_STATUSES.includes(
            analysisStatus,
          )
        ) {
          throw new CommonQueryRunnerException(
            `Deal ${deal.id} cannot be accepted: pre-analysis not finished`,
            CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
            {
              userFriendlyMessage: msg`O jurídico ainda não finalizou a pré-análise deste negócio. Marque o aceite depois que ela for finalizada (a Due começa no aceite).`,
            },
          );
        }

        if (analysisStatus === PRECATUR_JURIDICO_ANALYSIS_STATUS.REJECTED) {
          throw new CommonQueryRunnerException(
            `Deal ${deal.id} cannot be accepted: analysis rejected`,
            CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
            {
              userFriendlyMessage: msg`A análise jurídica deste negócio foi reprovada; não há proposta para aceitar.`,
            },
          );
        }

        if (!isDefined(folderContext)) {
          continue;
        }

        const [analysisRecord] =
          await this.precaturDocumentFolderService.withDealCivilStatus({
            workspaceId,
            records: [
              {
                ...(analysis as unknown as Record<string, unknown> & {
                  id: string;
                }),
                ...civilStatusInUpdate,
              },
            ],
          });

        const typesByRecordId =
          await this.precaturDocumentFolderService.getDocumentTypesForAnalyses({
            workspaceId,
            analyses: [
              analysis as unknown as Record<string, unknown> & {
                id: string;
                negociacaoId?: string | null;
              },
            ],
            analysisFolderContext: folderContext,
          });

        const missing = getPrecaturMissingDocuments({
          ruleItems,
          record: analysisRecord,
          presentDocumentTypes: typesByRecordId.get(analysis.id) ?? new Set(),
          documentTypeLabelByValue: folderContext.documentTypeLabelByValue,
        });

        if (missing.length > 0) {
          const missingText = missing.join(', ');

          throw new CommonQueryRunnerException(
            `Deal ${deal.id} cannot be accepted: missing ${missingText}`,
            CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
            {
              userFriendlyMessage: msg`Para marcar o aceite, anexe na aba Arquivos do precatório: ${missingText}. O aceite abre a Due para o jurídico.`,
            },
          );
        }
      }
    }, authContext);
  }
}
