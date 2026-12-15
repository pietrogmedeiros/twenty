import { Injectable, Logger } from '@nestjs/common';

import { FieldMetadataType } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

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
  PRECATUR_SHARED_FIELD_PAIRS,
  PRECATUR_SHARED_FIELDS_ANALYSIS_DEAL_FIELD,
  PRECATUR_SHARED_FIELDS_ANALYSIS_OBJECT_NAME,
  PRECATUR_SHARED_FIELDS_DEAL_OBJECT_NAME,
  type PrecaturSharedFieldPair,
} from 'src/modules/precatur-shared-fields/constants/precatur-shared-fields.constants';
import { type PrecaturSharedFieldSyncRequest } from 'src/modules/precatur-shared-fields/utils/get-precatur-shared-field-sync-requests.util';
import {
  getPrecaturSharedFieldUpdates,
  type PrecaturSharedFieldAllowedValues,
} from 'src/modules/precatur-shared-fields/utils/get-precatur-shared-field-updates.util';

type RecordValues = Record<string, unknown> & { id: string };

type SelectOption = { value: string };

type SharedFieldsSetup = {
  pairs: PrecaturSharedFieldPair[];
  allowedValues: PrecaturSharedFieldAllowedValues;
};

// Acerta os campos de mão dupla entre o negócio e a análise MAIS RECENTE dele.
// Grava como sistema (a pessoa talvez não possa editar o outro card), em nome
// de quem mexeu (o histórico mostra a pessoa). Só grava o que difere: a cópia
// de volta não muda nada e o laço para ali.
@Injectable()
export class PrecaturSharedFieldsService {
  private readonly logger = new Logger(PrecaturSharedFieldsService.name);

  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
  ) {}

  // Pares que existem (ativos) nos dois objetos deste workspace, e as opções
  // de cada campo de seleção. Sem nenhum par (código no ar antes dos campos):
  // não faz nada, sem erro.
  async getSetup(workspaceId: string): Promise<SharedFieldsSetup> {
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

    const activeFields = (objectName: string) => {
      const objectId = idByNameSingular[objectName];
      const objectMetadata = isDefined(objectId)
        ? findFlatEntityByIdInFlatEntityMaps({
            flatEntityId: objectId,
            flatEntityMaps: flatObjectMetadataMaps,
          })
        : undefined;

      return new Map(
        (isDefined(objectMetadata)
          ? getFlatFieldsFromFlatObjectMetadata(
              objectMetadata,
              flatFieldMetadataMaps,
            )
          : []
        )
          .filter((field) => field.isActive)
          .map((field) => [field.name, field]),
      );
    };

    const dealFields = activeFields(PRECATUR_SHARED_FIELDS_DEAL_OBJECT_NAME);
    const analysisFields = activeFields(
      PRECATUR_SHARED_FIELDS_ANALYSIS_OBJECT_NAME,
    );

    const pairs = PRECATUR_SHARED_FIELD_PAIRS.filter(
      ({ dealField, analysisField }) =>
        dealFields.has(dealField) && analysisFields.has(analysisField),
    );

    const toAllowedValues = (fields: typeof dealFields, fieldNames: string[]) =>
      new Map(
        fieldNames.flatMap((fieldName) => {
          const field = fields.get(fieldName);

          if (
            !isDefined(field) ||
            (field.type !== FieldMetadataType.MULTI_SELECT &&
              field.type !== FieldMetadataType.SELECT)
          ) {
            return [];
          }

          return [
            [
              fieldName,
              new Set(
                ((field.options as SelectOption[] | null) ?? []).map(
                  (option) => option.value,
                ),
              ),
            ] as const,
          ];
        }),
      );

    return {
      pairs,
      allowedValues: {
        deal: toAllowedValues(
          dealFields,
          pairs.map(({ dealField }) => dealField),
        ),
        analysis: toAllowedValues(
          analysisFields,
          pairs.map(({ analysisField }) => analysisField),
        ),
      },
    };
  }

  async sync(workspaceId: string, requests: PrecaturSharedFieldSyncRequest[]) {
    if (requests.length === 0) {
      return;
    }

    const setup = await this.getSetup(workspaceId);

    if (setup.pairs.length === 0) {
      return;
    }

    // Em ordem, um por vez: dois eventos do mesmo negócio no lote leem o
    // estado já acertado pelo anterior
    for (const request of requests) {
      try {
        await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
          () => this.syncOne(workspaceId, request, setup),
          buildPrecaturActorAuthContext(workspaceId, request.actorMemberId),
        );
      } catch (error) {
        // Um negócio com problema não impede os outros do lote
        this.logger.error(
          `Shared fields: deal ${request.dealId} not synced (${error instanceof Error ? error.message : String(error)})`,
        );
      }
    }
  }

  private async syncOne(
    workspaceId: string,
    request: PrecaturSharedFieldSyncRequest,
    { pairs, allowedValues }: SharedFieldsSetup,
  ) {
    const dealRepository =
      await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
        workspaceId,
        PRECATUR_SHARED_FIELDS_DEAL_OBJECT_NAME,
        { shouldBypassPermissionChecks: true },
      );
    const analysisRepository =
      await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
        workspaceId,
        PRECATUR_SHARED_FIELDS_ANALYSIS_OBJECT_NAME,
        { shouldBypassPermissionChecks: true },
      );

    const deal = await dealRepository.findOne({
      where: { id: request.dealId },
    });

    if (!isDefined(deal)) {
      return;
    }

    // Análise mais recente (apagadas ficam de fora: o repositório não devolve
    // registros na lixeira). Empate de criação: desempata pelo id.
    const [latestAnalysis] = await analysisRepository.find({
      where: { [PRECATUR_SHARED_FIELDS_ANALYSIS_DEAL_FIELD]: request.dealId },
      order: { createdAt: 'DESC', id: 'DESC' },
      take: 1,
    });

    if (!isDefined(latestAnalysis)) {
      return;
    }

    // A mudança veio de uma análise que não é a mais recente: ela não manda
    // no negócio
    if (
      isDefined(request.analysisId) &&
      latestAnalysis.id !== request.analysisId
    ) {
      return;
    }

    const { dealUpdate, analysisUpdate } = getPrecaturSharedFieldUpdates({
      deal,
      analysis: latestAnalysis,
      pairs,
      mode: request.mode,
      allowedValues,
      changedFieldNames: request.changedFieldNames,
    });

    if (
      Object.keys(dealUpdate).length === 0 &&
      Object.keys(analysisUpdate).length === 0
    ) {
      return;
    }

    const actor = buildPrecaturActor(
      await this.findMember(workspaceId, request.actorMemberId),
    );

    if (Object.keys(analysisUpdate).length > 0) {
      await analysisRepository.update(
        { id: latestAnalysis.id },
        { ...analysisUpdate, updatedBy: actor },
      );
    }

    if (Object.keys(dealUpdate).length > 0) {
      await dealRepository.update(
        { id: deal.id },
        { ...dealUpdate, updatedBy: actor },
      );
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
        `Shared fields: author not found (${error instanceof Error ? error.message : String(error)})`,
      );

      return null;
    }
  }
}
