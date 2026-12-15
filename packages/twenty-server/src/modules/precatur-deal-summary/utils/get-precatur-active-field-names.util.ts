import { isDefined } from 'twenty-shared/utils';

import { getFlatFieldsFromFlatObjectMetadata } from 'src/engine/api/graphql/workspace-schema-builder/utils/get-flat-fields-for-flat-object-metadata.util';
import { type WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { findFlatEntityByIdInFlatEntityMaps } from 'src/engine/metadata-modules/flat-entity/utils/find-flat-entity-by-id-in-flat-entity-maps.util';
import { buildObjectIdByNameMaps } from 'src/engine/metadata-modules/flat-object-metadata/utils/build-object-id-by-name-maps.util';

// Precatur: nomes dos campos ATIVOS de cada objeto pedido, neste workspace.
// Serve para a automação não gravar campo que o workspace não tem (código no
// ar antes do script de campos, ou workspace sem o recurso).
export const getPrecaturActiveFieldNames = async (
  flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
  workspaceId: string,
  objectNames: readonly string[],
): Promise<Record<string, Set<string>>> => {
  const { flatObjectMetadataMaps, flatFieldMetadataMaps } =
    await flatEntityMapsCacheService.getOrRecomputeManyOrAllFlatEntityMaps({
      workspaceId,
      flatMapsKeys: ['flatObjectMetadataMaps', 'flatFieldMetadataMaps'],
    });
  const { idByNameSingular } = buildObjectIdByNameMaps(flatObjectMetadataMaps);

  return Object.fromEntries(
    objectNames.map((objectName) => {
      const objectId = idByNameSingular[objectName];
      const objectMetadata = isDefined(objectId)
        ? findFlatEntityByIdInFlatEntityMaps({
            flatEntityId: objectId,
            flatEntityMaps: flatObjectMetadataMaps,
          })
        : undefined;

      return [
        objectName,
        new Set(
          isDefined(objectMetadata)
            ? getFlatFieldsFromFlatObjectMetadata(
                objectMetadata,
                flatFieldMetadataMaps,
              )
                .filter((field) => field.isActive)
                .map((field) => field.name)
            : [],
        ),
      ];
    }),
  );
};
