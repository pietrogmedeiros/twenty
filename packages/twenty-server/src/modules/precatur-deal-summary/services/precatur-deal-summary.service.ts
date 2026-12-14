import { Injectable, Logger } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import { getFlatFieldsFromFlatObjectMetadata } from 'src/engine/api/graphql/workspace-schema-builder/utils/get-flat-fields-for-flat-object-metadata.util';
import { WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { findFlatEntityByIdInFlatEntityMaps } from 'src/engine/metadata-modules/flat-entity/utils/find-flat-entity-by-id-in-flat-entity-maps.util';
import { buildObjectIdByNameMaps } from 'src/engine/metadata-modules/flat-object-metadata/utils/build-object-id-by-name-maps.util';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import {
  buildPrecaturActor,
  buildPrecaturActorAuthContext,
  type PrecaturActorMember,
} from 'src/modules/precatur-actor/utils/build-precatur-actor.util';
import {
  PRECATUR_DEAL_SUMMARY_ANALYSIS_DEAL_FIELD,
  PRECATUR_DEAL_SUMMARY_ANALYSIS_OBJECT_NAME,
  PRECATUR_DEAL_SUMMARY_DEAL_OBJECT_NAME,
  PRECATUR_DEAL_SUMMARY_MIRROR_FIELDS,
  type PrecaturDealSummaryMirrorField,
} from 'src/modules/precatur-deal-summary/constants/precatur-deal-summary.constants';
import { getPrecaturDealSummaryUpdate } from 'src/modules/precatur-deal-summary/utils/get-precatur-deal-summary-update.util';

type RecordValues = Record<string, unknown> & { id: string };

// Recopia nos negócios os campos espelhados da análise jurídica MAIS RECENTE
// de cada um (sem análise: os campos ficam vazios). Só grava o que mudou, em
// nome de quem mexeu na análise (o histórico do negócio mostra a pessoa).
@Injectable()
export class PrecaturDealSummaryService {
  private readonly logger = new Logger(PrecaturDealSummaryService.name);

  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
  ) {}

  // Campos espelhados que existem (ativos) na Negociação E na Análise deste
  // workspace. Sem nenhum (código no ar antes dos campos, ou workspace sem o
  // recurso): o espelho não faz nada, sem erro.
  private async getAvailableMirrorFields(
    workspaceId: string,
  ): Promise<PrecaturDealSummaryMirrorField[]> {
    const { flatObjectMetadataMaps, flatFieldMetadataMaps } =
      await this.flatEntityMapsCacheService.getOrRecomputeManyOrAllFlatEntityMaps(
        {
          workspaceId,
          flatMapsKeys: ['flatObjectMetadataMaps', 'flatFieldMetadataMaps'],
        },
      );
    const { idByNameSingular } = buildObjectIdByNameMaps(
      flatObjectMetadataMaps,
    );

    const activeFieldNames = (objectName: string) => {
      const objectId = idByNameSingular[objectName];
      const objectMetadata = isDefined(objectId)
        ? findFlatEntityByIdInFlatEntityMaps({
            flatEntityId: objectId,
            flatEntityMaps: flatObjectMetadataMaps,
          })
        : undefined;

      return new Set(
        isDefined(objectMetadata)
          ? getFlatFieldsFromFlatObjectMetadata(
              objectMetadata,
              flatFieldMetadataMaps,
            )
              .filter((field) => field.isActive)
              .map((field) => field.name)
          : [],
      );
    };

    const dealFields = activeFieldNames(PRECATUR_DEAL_SUMMARY_DEAL_OBJECT_NAME);
    const analysisFields = activeFieldNames(
      PRECATUR_DEAL_SUMMARY_ANALYSIS_OBJECT_NAME,
    );

    return PRECATUR_DEAL_SUMMARY_MIRROR_FIELDS.filter(
      ({ analysisField, dealField }) =>
        dealFields.has(dealField) && analysisFields.has(analysisField),
    );
  }

  async syncDeals(
    workspaceId: string,
    actorByDealId: Map<string, string | undefined>,
  ) {
    // Um grupo por pessoa: cada gravação leva o autor certo
    const dealIdsByActor = new Map<string | undefined, string[]>();

    for (const [dealId, actorMemberId] of actorByDealId) {
      dealIdsByActor.set(actorMemberId, [
        ...(dealIdsByActor.get(actorMemberId) ?? []),
        dealId,
      ]);
    }

    for (const [actorMemberId, dealIds] of dealIdsByActor) {
      await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        () => this.syncDealsAs(workspaceId, dealIds, actorMemberId),
        buildPrecaturActorAuthContext(workspaceId, actorMemberId),
      );
    }
  }

  private async syncDealsAs(
    workspaceId: string,
    dealIds: string[],
    actorMemberId: string | undefined,
  ) {
    if (dealIds.length === 0) {
      return;
    }

    const mirrorFields = await this.getAvailableMirrorFields(workspaceId);

    if (mirrorFields.length === 0) {
      return;
    }

    const dealRepository =
      await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
        workspaceId,
        PRECATUR_DEAL_SUMMARY_DEAL_OBJECT_NAME,
        { shouldBypassPermissionChecks: true },
      );
    const analysisRepository =
      await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
        workspaceId,
        PRECATUR_DEAL_SUMMARY_ANALYSIS_OBJECT_NAME,
        { shouldBypassPermissionChecks: true },
      );

    // Sem "select": moeda e texto rico são campos compostos (várias colunas) e
    // o ORM não aceita o nome do campo na lista de colunas
    const deals = await dealRepository.find({ where: { id: In(dealIds) } });

    if (deals.length === 0) {
      return;
    }

    // Análises dos negócios, da mais recente para a mais antiga (apagadas
    // ficam de fora: o repositório não devolve registros na lixeira)
    const analyses = await analysisRepository.find({
      where: { [PRECATUR_DEAL_SUMMARY_ANALYSIS_DEAL_FIELD]: In(dealIds) },
      // Empate de criação (lote/importação): desempata pelo id, sempre igual
      order: { createdAt: 'DESC', id: 'DESC' },
    });

    const latestAnalysisByDealId = new Map<string, RecordValues>();

    for (const analysis of analyses) {
      const dealId = analysis[PRECATUR_DEAL_SUMMARY_ANALYSIS_DEAL_FIELD];

      if (typeof dealId === 'string' && !latestAnalysisByDealId.has(dealId)) {
        latestAnalysisByDealId.set(dealId, analysis);
      }
    }

    const actor = buildPrecaturActor(
      await this.findMember(workspaceId, actorMemberId),
    );

    for (const deal of deals) {
      const update = getPrecaturDealSummaryUpdate(
        deal,
        latestAnalysisByDealId.get(deal.id) ?? null,
        mirrorFields,
      );

      if (Object.keys(update).length === 0) {
        continue;
      }

      // Um negócio com problema não impede os outros do lote
      try {
        await dealRepository.update(
          { id: deal.id },
          { ...update, updatedBy: actor },
        );
      } catch (error) {
        this.logger.error(
          `Deal summary: deal ${deal.id} not updated (${error instanceof Error ? error.message : String(error)})`,
        );
      }
    }
  }

  private async findMember(
    workspaceId: string,
    memberId: string | undefined,
  ): Promise<PrecaturActorMember | null> {
    if (!isDefined(memberId)) {
      return null;
    }

    try {
      const memberRepository =
        await this.globalWorkspaceOrmManager.getRepository<PrecaturActorMember>(
          workspaceId,
          'workspaceMember',
          { shouldBypassPermissionChecks: true },
        );

      return (
        (await memberRepository.findOne({ where: { id: memberId } })) ?? null
      );
    } catch (error) {
      this.logger.warn(
        `Deal summary: author not found (${error instanceof Error ? error.message : String(error)})`,
      );

      return null;
    }
  }
}
