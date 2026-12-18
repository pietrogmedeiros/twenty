import { useGetIsMetadataItemFromStandardApplication } from '@/object-metadata/hooks/useGetIsMetadataItemFromStandardApplication';
import { useObjectMetadataItems } from '@/object-metadata/hooks/useObjectMetadataItems';
import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { formatFieldMetadataItemAsColumnDefinition } from '@/object-metadata/utils/formatFieldMetadataItemAsColumnDefinition';
import { useObjectPermissions } from '@/object-record/hooks/useObjectPermissions';
import { isRecordFieldReadOnly } from '@/object-record/read-only/utils/isRecordFieldReadOnly';
import { RecordFieldsScopeContextProvider } from '@/object-record/record-field-list/contexts/RecordFieldsScopeContext';
import { RecordFieldListComponentInstanceContext } from '@/object-record/record-field-list/states/contexts/RecordFieldListComponentInstanceContext';
import { RECORD_INLINE_CELL_LABEL_WIDTH_IN_PX } from '@/object-record/record-inline-cell/constants/RecordInlineCellLabelWidthInPx';
import { recordFieldListHoverPositionComponentState } from '@/object-record/record-field-list/states/recordFieldListHoverPositionComponentState';
import { FieldsWidgetCellEditModePortal } from '@/page-layout/widgets/fields/components/FieldsWidgetCellEditModePortal';
import { FieldsWidgetCellHoveredPortal } from '@/page-layout/widgets/fields/components/FieldsWidgetCellHoveredPortal';
import { FieldsWidgetFieldItem } from '@/page-layout/widgets/fields/components/FieldsWidgetFieldItem';
import { usePrecaturStageMoveDraftUpdateRecord } from '@/precatur-stage-move/hooks/usePrecaturStageMoveDraftUpdateRecord';
import { type PrecaturStageMoveItemState } from '@/precatur-stage-move/utils/getPrecaturStageMoveItemStates';
import { getObjectPermissionsFromMapByObjectMetadataId } from '@/settings/roles/role-permissions/objects-permissions/utils/getObjectPermissionsFromMapByObjectMetadataId';
import { useSetAtomComponentState } from '@/ui/utilities/state/jotai/hooks/useSetAtomComponentState';
import { styled } from '@linaria/react';
import { isDefined } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledHint = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
  padding: 0 0 ${themeCssVariables.spacing[1]}
    calc(
      ${RECORD_INLINE_CELL_LABEL_WIDTH_IN_PX}px +
        ${themeCssVariables.spacing[8]}
    );
`;

type PrecaturStageMoveFieldListProps = {
  instanceId: string;
  objectMetadataItem: EnrichedObjectMetadataItem;
  draftRecordId: string;
  isLoading: boolean;
  itemStates: PrecaturStageMoveItemState[];
  stageLabel: string;
  isAdvisory?: boolean;
};

// Campos que faltam, com o mesmo editor do painel do card, ligados ao
// rascunho (PrecaturStageMoveDraftContext): nada vai ao servidor aqui
export const PrecaturStageMoveFieldList = ({
  instanceId,
  objectMetadataItem,
  draftRecordId,
  isLoading,
  itemStates,
  stageLabel,
  isAdvisory = false,
}: PrecaturStageMoveFieldListProps) => {
  const { objectMetadataItems } = useObjectMetadataItems();
  const { objectPermissionsByObjectMetadataId } = useObjectPermissions();
  const getIsMetadataItemFromStandardApplication =
    useGetIsMetadataItemFromStandardApplication();

  // Como no painel do card: passar o mouse marca a posição (célula destacada,
  // FieldsWidgetCellHoveredPortal) e o clique nela abre o editor
  // (FieldsWidgetCellEditModePortal); a posição indexa fieldRows
  const setRecordFieldListHoverPosition = useSetAtomComponentState(
    recordFieldListHoverPositionComponentState,
    instanceId,
  );

  const fieldRows = itemStates.flatMap(({ item, isDone }) => {
    const fieldMetadataItem = objectMetadataItem.fields.find(
      (field) => field.name === item.name,
    );

    return isDefined(fieldMetadataItem) ? [{ fieldMetadataItem, isDone }] : [];
  });

  return (
    <RecordFieldsScopeContextProvider value={{ scopeInstanceId: instanceId }}>
      <RecordFieldListComponentInstanceContext.Provider value={{ instanceId }}>
        {fieldRows.map(({ fieldMetadataItem, isDone }, index) => {
          const isReadOnly = isRecordFieldReadOnly({
            isRecordReadOnly: false,
            isSystemObject: objectMetadataItem.isSystem,
            objectPermissions: getObjectPermissionsFromMapByObjectMetadataId({
              objectPermissionsByObjectMetadataId,
              objectMetadataId: objectMetadataItem.id,
            }),
            isFieldFromStandardApplication:
              getIsMetadataItemFromStandardApplication(fieldMetadataItem),
            fieldMetadataItem: {
              id: fieldMetadataItem.id,
              isUIEditable: fieldMetadataItem.isUIEditable ?? true,
            },
            fieldDefinition: formatFieldMetadataItemAsColumnDefinition({
              field: fieldMetadataItem,
              position: index,
              objectMetadataItem,
              showLabel: true,
              labelWidth: RECORD_INLINE_CELL_LABEL_WIDTH_IN_PX,
            }),
            objectPermissionsByObjectMetadataId,
          });

          return (
            <div key={`${draftRecordId}:${fieldMetadataItem.id}`}>
              <FieldsWidgetFieldItem
                fieldMetadataItem={fieldMetadataItem}
                globalIndex={index}
                recordId={draftRecordId}
                targetObjectNameSingular={objectMetadataItem.nameSingular}
                objectMetadataItem={objectMetadataItem}
                objectMetadataItems={objectMetadataItems}
                objectPermissionsByObjectMetadataId={
                  objectPermissionsByObjectMetadataId
                }
                isRecordReadOnly={false}
                useUpdateRecord={usePrecaturStageMoveDraftUpdateRecord}
                recordLoading={isLoading}
                instanceId={instanceId}
                onMouseEnter={() => setRecordFieldListHoverPosition(index)}
                missingRequiredStageLabel={
                  isDone || isAdvisory ? undefined : stageLabel
                }
                advisoryStageLabel={
                  !isDone && isAdvisory ? stageLabel : undefined
                }
              />
              {isReadOnly && !isDone && (
                <StyledHint>
                  Você não pode editar este campo: peça a quem pode.
                </StyledHint>
              )}
            </div>
          );
        })}
        <FieldsWidgetCellHoveredPortal
          objectMetadataItem={objectMetadataItem}
          recordId={draftRecordId}
          flattenedFieldMetadataItems={fieldRows.map(
            ({ fieldMetadataItem }) => fieldMetadataItem,
          )}
        />
        <FieldsWidgetCellEditModePortal
          objectMetadataItem={objectMetadataItem}
          recordId={draftRecordId}
          flattenedFieldMetadataItems={fieldRows.map(
            ({ fieldMetadataItem }) => fieldMetadataItem,
          )}
        />
      </RecordFieldListComponentInstanceContext.Provider>
    </RecordFieldsScopeContextProvider>
  );
};
