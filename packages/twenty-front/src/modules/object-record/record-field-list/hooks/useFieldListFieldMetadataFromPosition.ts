import { useFieldListFieldMetadataItems } from '@/object-record/record-field-list/hooks/useFieldListFieldMetadataItems';
import { recordFieldListCellEditModePositionComponentState } from '@/object-record/record-field-list/states/recordFieldListCellEditModePositionComponentState';
import { recordFieldListHoverPositionComponentState } from '@/object-record/record-field-list/states/recordFieldListHoverPositionComponentState';
import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';
import { isDefined } from 'twenty-shared/utils';

// Precatur: as mesmas opções com que o RecordFieldList montou a lista; com
// opções diferentes a posição do mouse aponta para outro campo
export type FieldListOptions = {
  excludeFieldMetadataIds?: string[];
  showRelationSections?: boolean;
  excludeCreatedAtAndUpdatedAt?: boolean;
  onlyFieldMetadataIds?: string[];
};

type UseFieldListFieldMetadataFromPositionProps = {
  objectNameSingular: string;
  fieldListOptions?: FieldListOptions;
};

export const useFieldListFieldMetadataFromPosition = ({
  objectNameSingular,
  fieldListOptions,
}: UseFieldListFieldMetadataFromPositionProps) => {
  const recordFieldListHoverPosition = useAtomComponentStateValue(
    recordFieldListHoverPositionComponentState,
  );

  const recordFieldListCellEditModePosition = useAtomComponentStateValue(
    recordFieldListCellEditModePositionComponentState,
  );

  const {
    inlineFieldMetadataItems,
    legacyActivityTargetFieldMetadataItems,
    boxedRelationFieldMetadataItems,
  } = useFieldListFieldMetadataItems({
    objectNameSingular,
    ...fieldListOptions,
  });

  const fieldMetadataItems = [
    ...legacyActivityTargetFieldMetadataItems,
    ...inlineFieldMetadataItems,
    ...boxedRelationFieldMetadataItems,
  ];

  const hoveredFieldMetadataItem = isDefined(recordFieldListHoverPosition)
    ? fieldMetadataItems.at(recordFieldListHoverPosition)
    : undefined;

  const editedFieldMetadataItem = isDefined(recordFieldListCellEditModePosition)
    ? fieldMetadataItems.at(recordFieldListCellEditModePosition)
    : undefined;

  return {
    hoveredFieldMetadataItem,
    editedFieldMetadataItem,
  };
};
