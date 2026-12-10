import { useLabelIdentifierFieldMetadataItem } from '@/object-metadata/hooks/useLabelIdentifierFieldMetadataItem';
import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { useObjectMetadataItems } from '@/object-metadata/hooks/useObjectMetadataItems';
import { useObjectPermissions } from '@/object-record/hooks/useObjectPermissions';
import { categorizeRelationFields } from '@/object-record/record-field-list/utils/categorizeRelationFields';
import { isFieldCellSupported } from '@/object-record/utils/isFieldCellSupported';
import { useIsFeatureEnabled } from '@/workspace/hooks/useIsFeatureEnabled';
import groupBy from 'lodash.groupby';
import { CoreObjectNameSingular, FieldMetadataType } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { FeatureFlagKey } from '~/generated-metadata/graphql';

type UseFieldListFieldMetadataItemsProps = {
  objectNameSingular: string;
  excludeFieldMetadataIds?: string[];
  excludeCreatedAtAndUpdatedAt?: boolean;
  showRelationSections?: boolean;
  includeSystemObjectRelations?: boolean;
  // Precatur: quando definido, mostra SÓ estes campos, nesta ordem (lista vinda de uma visão)
  onlyFieldMetadataIds?: string[];
};

export const useFieldListFieldMetadataItems = ({
  objectNameSingular,
  excludeFieldMetadataIds = [],
  showRelationSections = true,
  excludeCreatedAtAndUpdatedAt = true,
  includeSystemObjectRelations = false,
  onlyFieldMetadataIds,
}: UseFieldListFieldMetadataItemsProps) => {
  const hasFieldSelection =
    isDefined(onlyFieldMetadataIds) && onlyFieldMetadataIds.length > 0;
  const { labelIdentifierFieldMetadataItem } =
    useLabelIdentifierFieldMetadataItem({
      objectNameSingular,
    });

  const { objectPermissionsByObjectMetadataId } = useObjectPermissions();

  const { objectMetadataItem } = useObjectMetadataItem({
    objectNameSingular,
  });

  const { objectMetadataItems } = useObjectMetadataItems();

  const isJunctionRelationsEnabled = useIsFeatureEnabled(
    FeatureFlagKey.IS_JUNCTION_RELATIONS_ENABLED,
  );

  const availableFieldMetadataItems = objectMetadataItem.readableFields
    .filter(
      (fieldMetadataItem) =>
        isFieldCellSupported(fieldMetadataItem, objectMetadataItems, {
          includeSystemObjectRelations,
        }) &&
        fieldMetadataItem.id !== labelIdentifierFieldMetadataItem?.id &&
        !excludeFieldMetadataIds.includes(fieldMetadataItem.id) &&
        (!hasFieldSelection ||
          onlyFieldMetadataIds.includes(fieldMetadataItem.id)) &&
        (!excludeCreatedAtAndUpdatedAt ||
          (fieldMetadataItem.name !== 'createdAt' &&
            fieldMetadataItem.name !== 'deletedAt')) &&
        // com seleção de campos, um campo de relação escolhido aparece mesmo sem as seções de relação
        (showRelationSections ||
          hasFieldSelection ||
          (fieldMetadataItem.type !== FieldMetadataType.RELATION &&
            fieldMetadataItem.type !== FieldMetadataType.MORPH_RELATION)),
    )
    .sort((fieldMetadataItemA, fieldMetadataItemB) =>
      fieldMetadataItemA.name.localeCompare(fieldMetadataItemB.name),
    );

  const { inlineFieldMetadataItems, relationFieldMetadataItems } = groupBy(
    availableFieldMetadataItems
      .filter(
        (fieldMetadataItem) =>
          fieldMetadataItem.name !== 'createdAt' &&
          fieldMetadataItem.name !== 'deletedAt',
      )
      .filter(
        (fieldMetadataItem) =>
          !(
            fieldMetadataItem.type === FieldMetadataType.RICH_TEXT &&
            fieldMetadataItem.name === 'bodyV2' &&
            (objectNameSingular === CoreObjectNameSingular.Note ||
              objectNameSingular === CoreObjectNameSingular.Task)
          ),
      ),
    (fieldMetadataItem) =>
      fieldMetadataItem.type === FieldMetadataType.RELATION ||
      fieldMetadataItem.type === FieldMetadataType.MORPH_RELATION
        ? 'relationFieldMetadataItems'
        : 'inlineFieldMetadataItems',
  );

  const {
    activityTargetFields,
    inlineRelationFields,
    junctionRelationFields,
    boxedRelationFields,
  } = categorizeRelationFields({
    relationFields: relationFieldMetadataItems ?? [],
    objectNameSingular,
    objectPermissionsByObjectMetadataId,
    isJunctionRelationsEnabled,
  });

  const allInlineFieldMetadataItems = [
    ...(inlineFieldMetadataItems ?? []),
    ...inlineRelationFields,
  ].sort((a, b) =>
    hasFieldSelection
      ? onlyFieldMetadataIds.indexOf(a.id) - onlyFieldMetadataIds.indexOf(b.id)
      : a.name.localeCompare(b.name),
  );

  return {
    inlineFieldMetadataItems: allInlineFieldMetadataItems,
    legacyActivityTargetFieldMetadataItems: activityTargetFields,
    junctionRelationFieldMetadataItems: junctionRelationFields,
    boxedRelationFieldMetadataItems: boxedRelationFields,
  };
};
