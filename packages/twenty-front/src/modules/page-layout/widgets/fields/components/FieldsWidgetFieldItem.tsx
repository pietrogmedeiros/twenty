import { ActivityTargetsInlineCell } from '@/activities/inline-cell/components/ActivityTargetsInlineCell';
import { useGetIsMetadataItemFromStandardApplication } from '@/object-metadata/hooks/useGetIsMetadataItemFromStandardApplication';
import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';
import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { formatFieldMetadataItemAsColumnDefinition } from '@/object-metadata/utils/formatFieldMetadataItemAsColumnDefinition';
import { isRecordFieldReadOnly } from '@/object-record/read-only/utils/isRecordFieldReadOnly';
import { isActivityTargetField } from '@/object-record/record-field-list/utils/categorizeRelationFields';
import {
  FieldContext,
  type RecordUpdateHook,
} from '@/object-record/record-field/ui/contexts/FieldContext';
import { RecordFieldComponentInstanceContext } from '@/object-record/record-field/ui/states/contexts/RecordFieldComponentInstanceContext';
import { isJunctionRelationForbidden } from '@/object-record/record-field/ui/utils/junction/isJunctionRelationForbidden';
import { RecordInlineCell } from '@/object-record/record-inline-cell/components/RecordInlineCell';
import { RECORD_INLINE_CELL_LABEL_WIDTH_IN_PX } from '@/object-record/record-inline-cell/constants/RecordInlineCellLabelWidthInPx';
import { RECORD_INLINE_CELL_MULTILINE_MAX_ROWS } from '@/object-record/record-inline-cell/constants/RecordInlineCellMultilineMaxRows';
import { getRecordFieldInputInstanceId } from '@/object-record/utils/getRecordFieldInputId';
import { getObjectPermissionsFromMapByObjectMetadataId } from '@/settings/roles/role-permissions/objects-permissions/utils/getObjectPermissionsFromMapByObjectMetadataId';
import { styled } from '@linaria/react';
import { t } from '@lingui/core/macro';
import {
  type CoreObjectNameSingular,
  type ObjectPermissions,
} from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme-constants';

type FieldsWidgetFieldItemProps = {
  fieldMetadataItem: FieldMetadataItem;
  globalIndex: number;
  recordId: string;
  targetObjectNameSingular: string;
  objectMetadataItem: EnrichedObjectMetadataItem;
  objectMetadataItems: EnrichedObjectMetadataItem[];
  objectPermissionsByObjectMetadataId: Record<
    string,
    ObjectPermissions & { objectMetadataId: string }
  >;
  isRecordReadOnly: boolean;
  useUpdateRecord: RecordUpdateHook;
  recordLoading: boolean;
  instanceId: string;
  onMouseEnter: () => void;
  // Rótulo da próxima etapa que exige este campo e ainda não foi preenchido
  missingRequiredStageLabel?: string;
  // Rótulo da etapa que recomenda o campo ("aviso:" na regra; não trava)
  advisoryStageLabel?: string;
};

// Linha do campo + ponto vermelho (sobre o canto do ícone, sem mudar o alinhamento)
const StyledFieldRow = styled.div`
  position: relative;
  width: 100%;
`;

const StyledMissingRequiredDot = styled.span<{ isAdvisory?: boolean }>`
  background: ${({ isAdvisory }) =>
    isAdvisory === true
      ? themeCssVariables.color.amber5
      : themeCssVariables.color.red5};
  border: 1px solid ${themeCssVariables.background.primary};
  border-radius: 50%;
  height: 7px;
  left: 12px;
  pointer-events: auto;
  position: absolute;
  top: 1px;
  width: 7px;
  z-index: 1;
`;

export const FieldsWidgetFieldItem = ({
  fieldMetadataItem,
  globalIndex,
  recordId,
  targetObjectNameSingular,
  objectMetadataItem,
  objectMetadataItems,
  objectPermissionsByObjectMetadataId,
  isRecordReadOnly,
  useUpdateRecord,
  recordLoading,
  instanceId,
  onMouseEnter,
  missingRequiredStageLabel,
  advisoryStageLabel,
}: FieldsWidgetFieldItemProps) => {
  const getIsMetadataItemFromStandardApplication =
    useGetIsMetadataItemFromStandardApplication();

  const isActivityTarget = isActivityTargetField(
    fieldMetadataItem.name,
    targetObjectNameSingular,
  );

  const fieldDefinition = formatFieldMetadataItemAsColumnDefinition({
    field: fieldMetadataItem,
    position: globalIndex,
    objectMetadataItem,
    showLabel: true,
    labelWidth: RECORD_INLINE_CELL_LABEL_WIDTH_IN_PX,
  });

  return (
    <FieldContext.Provider
      key={recordId + fieldMetadataItem.id}
      value={{
        recordId,
        maxWidth: 200,
        isLabelIdentifier: false,
        fieldDefinition,
        useUpdateRecord,
        // Valores longos (texto, nome do registro relacionado) quebram em linhas
        // em vez de serem cortados com "..." (os balões de hover/edição do
        // FieldsWidget repetem isto: FieldsWidgetCell*Portal)
        isDisplayModeFixHeight: false,
        displayedMaxRows: RECORD_INLINE_CELL_MULTILINE_MAX_ROWS,
        isRecordFieldReadOnly: isRecordFieldReadOnly({
          isRecordReadOnly,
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
          fieldDefinition,
          objectPermissionsByObjectMetadataId,
        }),
        onMouseEnter,
        anchorId: `${getRecordFieldInputInstanceId({
          recordId,
          fieldName: fieldMetadataItem.name,
          prefix: instanceId,
        })}`,
        isForbidden: isJunctionRelationForbidden({
          fieldMetadataItem,
          sourceObjectMetadataId: objectMetadataItem.id,
          objectMetadataItems,
          objectPermissionsByObjectMetadataId,
        }),
      }}
    >
      <StyledFieldRow>
        {isDefined(missingRequiredStageLabel) ? (
          <StyledMissingRequiredDot
            title={t`Required to move to "${missingRequiredStageLabel}"`}
          />
        ) : (
          isDefined(advisoryStageLabel) && (
            <StyledMissingRequiredDot
              isAdvisory
              title={`Recomendado antes de "${advisoryStageLabel}" (não trava)`}
            />
          )
        )}
        {isActivityTarget ? (
          <ActivityTargetsInlineCell
            componentInstanceId={getRecordFieldInputInstanceId({
              recordId,
              fieldName: fieldMetadataItem.name,
              prefix: instanceId,
            })}
            activityObjectNameSingular={
              targetObjectNameSingular as
                | CoreObjectNameSingular.Note
                | CoreObjectNameSingular.Task
            }
            activityRecordId={recordId}
            showLabel={true}
            maxWidth={200}
          />
        ) : (
          <RecordFieldComponentInstanceContext.Provider
            value={{
              instanceId: getRecordFieldInputInstanceId({
                recordId,
                fieldName: fieldMetadataItem.name,
                prefix: instanceId,
              }),
            }}
          >
            <RecordInlineCell loading={recordLoading} />
          </RecordFieldComponentInstanceContext.Provider>
        )}
      </StyledFieldRow>
    </FieldContext.Provider>
  );
};
