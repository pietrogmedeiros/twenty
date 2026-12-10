import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';

import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { RecordFieldListCellHoveredPortalContent } from '@/object-record/record-field-list/anchored-portal/components/RecordFieldListCellHoveredPortalContent';
import { RecordFieldListInputContextProvider } from '@/object-record/record-field-list/anchored-portal/components/RecordFieldListInputContextProvider';
import {
  type FieldListOptions,
  useFieldListFieldMetadataFromPosition,
} from '@/object-record/record-field-list/hooks/useFieldListFieldMetadataFromPosition';
import { RecordFieldListComponentInstanceContext } from '@/object-record/record-field-list/states/contexts/RecordFieldListComponentInstanceContext';
import { recordFieldListHoverPositionComponentState } from '@/object-record/record-field-list/states/recordFieldListHoverPositionComponentState';
import { RECORD_INLINE_CELL_MULTILINE_MAX_ROWS } from '@/object-record/record-inline-cell/constants/RecordInlineCellMultilineMaxRows';
import { RecordInlineCellAnchoredPortal } from '@/object-record/record-inline-cell/components/RecordInlineCellAnchoredPortal';
import { useAvailableComponentInstanceIdOrThrow } from '@/ui/utilities/state/component-state/hooks/useAvailableComponentInstanceIdOrThrow';
import { isDefined } from 'twenty-shared/utils';

type RecordFieldListCellHoveredPortalProps = {
  objectMetadataItem: EnrichedObjectMetadataItem;
  recordId: string;
  // Precatur: as opções da lista (ver useFieldListFieldMetadataFromPosition)
  fieldListOptions?: FieldListOptions;
};

export const RecordFieldListCellHoveredPortal = ({
  objectMetadataItem,
  recordId,
  fieldListOptions,
}: RecordFieldListCellHoveredPortalProps) => {
  const instanceId = useAvailableComponentInstanceIdOrThrow(
    RecordFieldListComponentInstanceContext,
  );

  const recordFieldListHoverPosition = useAtomComponentStateValue(
    recordFieldListHoverPositionComponentState,
  );

  const { hoveredFieldMetadataItem } = useFieldListFieldMetadataFromPosition({
    objectNameSingular: objectMetadataItem.nameSingular,
    fieldListOptions,
  });

  // cartão de campos escolhidos: várias linhas, como a célula de baixo
  const hasFieldSelection = isDefined(fieldListOptions?.onlyFieldMetadataIds);

  if (
    !isDefined(recordFieldListHoverPosition) ||
    !isDefined(hoveredFieldMetadataItem)
  ) {
    return null;
  }

  return (
    <RecordInlineCellAnchoredPortal
      fieldMetadataItem={hoveredFieldMetadataItem}
      objectMetadataItem={objectMetadataItem}
      recordId={recordId}
      instanceIdPrefix={instanceId}
      isMultilineDisplay={hasFieldSelection}
      displayedMaxRows={
        hasFieldSelection ? RECORD_INLINE_CELL_MULTILINE_MAX_ROWS : undefined
      }
    >
      <RecordFieldListInputContextProvider
        fieldMetadataItem={hoveredFieldMetadataItem}
        objectMetadataItem={objectMetadataItem}
        recordId={recordId}
        instanceIdPrefix={instanceId}
      >
        <RecordFieldListCellHoveredPortalContent />
      </RecordFieldListInputContextProvider>
    </RecordInlineCellAnchoredPortal>
  );
};
