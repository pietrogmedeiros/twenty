import { isDefined } from 'twenty-shared/utils';

import { type WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { findFlatEntityByIdInFlatEntityMaps } from 'src/engine/metadata-modules/flat-entity/utils/find-flat-entity-by-id-in-flat-entity-maps.util';
import { buildFieldMapsFromFlatObjectMetadata } from 'src/engine/metadata-modules/flat-field-metadata/utils/build-field-maps-from-flat-object-metadata.util';
import { buildObjectIdByNameMaps } from 'src/engine/metadata-modules/flat-object-metadata/utils/build-object-id-by-name-maps.util';

// Campos de um objeto neste workspace (vazio quando o objeto não existe): os
// recursos opcionais do chat só funcionam depois que o criar-chat.mjs cria o
// campo deles
export const getPrecaturObjectFieldNames = async (
  flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
  workspaceId: string,
  objectNameSingular: string,
): Promise<Set<string>> => {
  const { flatObjectMetadataMaps, flatFieldMetadataMaps } =
    await flatEntityMapsCacheService.getOrRecomputeManyOrAllFlatEntityMaps({
      workspaceId,
      flatMapsKeys: ['flatObjectMetadataMaps', 'flatFieldMetadataMaps'],
    });

  const objectId = buildObjectIdByNameMaps(flatObjectMetadataMaps)
    .idByNameSingular[objectNameSingular];
  const flatObjectMetadata = isDefined(objectId)
    ? findFlatEntityByIdInFlatEntityMaps({
        flatEntityId: objectId,
        flatEntityMaps: flatObjectMetadataMaps,
      })
    : undefined;

  if (!isDefined(flatObjectMetadata)) {
    return new Set();
  }

  const { fieldIdByName } = buildFieldMapsFromFlatObjectMetadata(
    flatFieldMetadataMaps,
    flatObjectMetadata,
  );

  return new Set(Object.keys(fieldIdByName));
};
