import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';

import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { RecordFieldListInputContextProvider } from '@/object-record/record-field-list/anchored-portal/components/RecordFieldListInputContextProvider';
import {
  type FieldListOptions,
  useFieldListFieldMetadataFromPosition,
} from '@/object-record/record-field-list/hooks/useFieldListFieldMetadataFromPosition';
import { RecordFieldListComponentInstanceContext } from '@/object-record/record-field-list/states/contexts/RecordFieldListComponentInstanceContext';
import { recordFieldListCellEditModePositionComponentState } from '@/object-record/record-field-list/states/recordFieldListCellEditModePositionComponentState';
import { FieldInput } from '@/object-record/record-field/ui/components/FieldInput';
import { RECORD_INLINE_CELL_MULTILINE_MAX_ROWS } from '@/object-record/record-inline-cell/constants/RecordInlineCellMultilineMaxRows';
import { RecordInlineCellAnchoredPortal } from '@/object-record/record-inline-cell/components/RecordInlineCellAnchoredPortal';
import { RecordInlineCellEditMode } from '@/object-record/record-inline-cell/components/RecordInlineCellEditMode';
import { useAvailableComponentInstanceIdOrThrow } from '@/ui/utilities/state/component-state/hooks/useAvailableComponentInstanceIdOrThrow';
import { isDefined } from 'twenty-shared/utils';

type RecordFieldListCellEditModePortalProps = {
  objectMetadataItem: EnrichedObjectMetadataItem;
  recordId: string;
  // Precatur: as opções da lista (ver useFieldListFieldMetadataFromPosition)
  fieldListOptions?: FieldListOptions;
};

export const RecordFieldListCellEditModePortal = ({
  objectMetadataItem,
  recordId,
  fieldListOptions,
}: RecordFieldListCellEditModePortalProps) => {
  const instanceId = useAvailableComponentInstanceIdOrThrow(
    RecordFieldListComponentInstanceContext,
  );

  const recordFieldListCellEditModePosition = useAtomComponentStateValue(
    recordFieldListCellEditModePositionComponentState,
  );

  const { editedFieldMetadataItem } = useFieldListFieldMetadataFromPosition({
    objectNameSingular: objectMetadataItem.nameSingular,
    fieldListOptions,
  });

  // cartão de campos escolhidos: várias linhas, como a célula de baixo
  const hasFieldSelection = isDefined(fieldListOptions?.onlyFieldMetadataIds);

  if (
    !isDefined(recordFieldListCellEditModePosition) ||
    !isDefined(editedFieldMetadataItem)
  ) {
    return null;
  }

  return (
    <RecordInlineCellAnchoredPortal
      fieldMetadataItem={editedFieldMetadataItem}
      objectMetadataItem={objectMetadataItem}
      recordId={recordId}
      instanceIdPrefix={instanceId}
      isMultilineDisplay={hasFieldSelection}
      displayedMaxRows={
        hasFieldSelection ? RECORD_INLINE_CELL_MULTILINE_MAX_ROWS : undefined
      }
    >
      <RecordFieldListInputContextProvider
        fieldMetadataItem={editedFieldMetadataItem}
        objectMetadataItem={objectMetadataItem}
        recordId={recordId}
        instanceIdPrefix={instanceId}
      >
        <RecordInlineCellEditMode>
          <FieldInput />
        </RecordInlineCellEditMode>
      </RecordFieldListInputContextProvider>
    </RecordInlineCellAnchoredPortal>
  );
};
