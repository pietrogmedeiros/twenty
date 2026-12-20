import { useObjectMetadataItems } from '@/object-metadata/hooks/useObjectMetadataItems';
import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';
import { formatFieldMetadataItemAsColumnDefinition } from '@/object-metadata/utils/formatFieldMetadataItemAsColumnDefinition';
import { useObjectPermissions } from '@/object-record/hooks/useObjectPermissions';
import { useUpdateOneRecord } from '@/object-record/hooks/useUpdateOneRecord';
import { useIsRecordFieldReadOnly } from '@/object-record/read-only/hooks/useIsRecordFieldReadOnly';
import {
  FieldContext,
  type RecordUpdateHook,
  type RecordUpdateHookParams,
} from '@/object-record/record-field/ui/contexts/FieldContext';
import { FieldFocusStaticFocusedProvider } from '@/object-record/record-field/ui/contexts/FieldFocusContextProvider';
import { RecordFieldComponentInstanceContext } from '@/object-record/record-field/ui/states/contexts/RecordFieldComponentInstanceContext';
import { isJunctionRelationForbidden } from '@/object-record/record-field/ui/utils/junction/isJunctionRelationForbidden';
import { RecordInlineCellAnchoredPortalContext } from '@/object-record/record-inline-cell/components/RecordInlineCellAnchoredPortalContext';
import { RecordInlineCellCloseOnSidePanelOpeningEffect } from '@/object-record/record-inline-cell/components/RecordInlineCellCloseOnSidePanelOpeningEffect';
import { RECORD_INLINE_CELL_LABEL_WIDTH_IN_PX } from '@/object-record/record-inline-cell/constants/RecordInlineCellLabelWidthInPx';
import { getRecordFieldInputInstanceId } from '@/object-record/utils/getRecordFieldInputId';
import { PrecaturStageMoveDraftContext } from '@/precatur-stage-move/contexts/PrecaturStageMoveDraftContext';
import { usePrecaturStageMoveDraftUpdateRecord } from '@/precatur-stage-move/hooks/usePrecaturStageMoveDraftUpdateRecord';
import { useContext } from 'react';
import { createPortal } from 'react-dom';
import { isDefined } from 'twenty-shared/utils';

type RecordInlineCellAnchoredPortalProps = {
  fieldMetadataItem: Pick<
    FieldMetadataItem,
    | 'id'
    | 'universalIdentifier'
    | 'name'
    | 'type'
    | 'createdAt'
    | 'updatedAt'
    | 'label'
    | 'settings'
    | 'relation'
  >;
  objectMetadataItem: EnrichedObjectMetadataItem;
  recordId: string;
  instanceIdPrefix: string;
  children: React.ReactNode;
  onCloseEditMode?: () => void;
  // Precatur: o balão repete a célula de baixo. Painel do registro: valor em
  // várias linhas (até displayedMaxRows); kanban/calendário e registro
  // expandido de uma relação (células de altura fixa): uma linha, como no
  // Twenty original (padrão).
  isMultilineDisplay?: boolean;
  displayedMaxRows?: number;
};

export const RecordInlineCellAnchoredPortal = ({
  fieldMetadataItem,
  objectMetadataItem,
  recordId,
  instanceIdPrefix,
  children,
  onCloseEditMode,
  isMultilineDisplay = false,
  displayedMaxRows,
}: RecordInlineCellAnchoredPortalProps) => {
  const fieldInstanceId = getRecordFieldInputInstanceId({
    recordId,
    fieldName: fieldMetadataItem.name,
    prefix: instanceIdPrefix,
  });

  const anchorElement = document.getElementById(fieldInstanceId);

  const isRecordFieldReadOnly = useIsRecordFieldReadOnly({
    fieldMetadataId: fieldMetadataItem.id,
    objectMetadataId: objectMetadataItem.id,
    recordId: recordId ?? '',
  });

  const { objectPermissionsByObjectMetadataId } = useObjectPermissions();
  const { objectMetadataItems } = useObjectMetadataItems();

  const isForbidden = isJunctionRelationForbidden({
    fieldMetadataItem,
    sourceObjectMetadataId: objectMetadataItem.id,
    objectMetadataItems,
    objectPermissionsByObjectMetadataId,
  });

  const { updateOneRecord } = useUpdateOneRecord();

  const useUpdateOneObjectRecordMutation: RecordUpdateHook = () => {
    const updateEntity = ({ variables }: RecordUpdateHookParams) => {
      updateOneRecord({
        objectNameSingular: objectMetadataItem.nameSingular,
        idToUpdate: variables.where.id as string,
        updateOneRecordInput: variables.updateOneRecordInput,
      });
    };

    return [updateEntity, { loading: false }];
  };

  // Precatur: no pop-up de mudança de etapa o registro é um rascunho e o que
  // muda (limpar o campo, por exemplo) fica nele, sem ir ao servidor
  const precaturStageMoveDraftContext = useContext(
    PrecaturStageMoveDraftContext,
  );
  const isPrecaturStageMoveDraft =
    precaturStageMoveDraftContext?.isDraftRecordId(recordId) === true;

  if (!isDefined(anchorElement) || !isDefined(recordId)) {
    return null;
  }

  return (
    <FieldFocusStaticFocusedProvider>
      <FieldContext.Provider
        key={recordId + fieldMetadataItem.id}
        value={{
          recordId,
          maxWidth: 200,
          isLabelIdentifier: false,
          fieldDefinition: formatFieldMetadataItemAsColumnDefinition({
            field: fieldMetadataItem,
            position: 0,
            objectMetadataItem,
            showLabel: true,
            labelWidth: RECORD_INLINE_CELL_LABEL_WIDTH_IN_PX,
          }),
          useUpdateRecord: isPrecaturStageMoveDraft
            ? usePrecaturStageMoveDraftUpdateRecord
            : useUpdateOneObjectRecordMutation,
          isDisplayModeFixHeight: !isMultilineDisplay,
          displayedMaxRows,
          isRecordFieldReadOnly,
          isForbidden,
          onCloseEditMode,
        }}
      >
        <>
          {createPortal(
            <RecordFieldComponentInstanceContext.Provider
              value={{
                instanceId: fieldInstanceId,
              }}
            >
              <RecordInlineCellAnchoredPortalContext
                isMultilineDisplay={isMultilineDisplay}
              >
                {children}

                <RecordInlineCellCloseOnSidePanelOpeningEffect />
              </RecordInlineCellAnchoredPortalContext>
            </RecordFieldComponentInstanceContext.Provider>,
            anchorElement,
          )}
        </>
      </FieldContext.Provider>
    </FieldFocusStaticFocusedProvider>
  );
};
