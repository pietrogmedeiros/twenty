import { isFieldValueEmpty } from '@/object-record/record-field/ui/utils/isFieldValueEmpty';
import { recordStoreFamilyState } from '@/object-record/record-store/states/recordStoreFamilyState';
import { FieldsWidgetFieldList } from '@/page-layout/widgets/fields/components/FieldsWidgetFieldList';
import { FieldsWidgetGroupContainer } from '@/page-layout/widgets/fields/components/FieldsWidgetGroupContainer';
import { type FieldsWidgetGroup as FieldsWidgetGroupType } from '@/page-layout/widgets/fields/types/FieldsWidgetGroup';
import { useTargetRecord } from '@/ui/layout/contexts/useTargetRecord';
import { useAtomFamilyStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue';
import { styled } from '@linaria/react';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledPropertyBox = styled.div`
  align-self: stretch;
  border-radius: ${themeCssVariables.border.radius.sm};
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[2]};
  padding-bottom: ${themeCssVariables.spacing[2]};
  padding-top: ${themeCssVariables.spacing[2]};
`;

type FieldsWidgetGroupProps = {
  group: FieldsWidgetGroupType;
  instanceId: string;
  missingRequiredFields: Map<string, string>;
  advisoryFields: Map<string, string>;
  defaultExpanded?: boolean;
};

// Uma seção do painel do card, com o contador de campos preenchidos.
export const FieldsWidgetGroup = ({
  group,
  instanceId,
  missingRequiredFields,
  advisoryFields,
  defaultExpanded = true,
}: FieldsWidgetGroupProps) => {
  const targetRecord = useTargetRecord();

  const recordStore = useAtomFamilyStateValue(
    recordStoreFamilyState,
    targetRecord.id,
  );

  const filledCount = group.fields.filter(
    ({ fieldMetadataItem }) =>
      !isFieldValueEmpty({
        fieldDefinition: { type: fieldMetadataItem.type },
        fieldValue: recordStore?.[fieldMetadataItem.name],
        selectOptionValues: fieldMetadataItem.options?.map(
          (option) => option.value,
        ),
      }),
  ).length;

  // Seção recolhida não esconde o aviso: o título leva o ponto
  const marker = group.fields.some(({ fieldMetadataItem }) =>
    missingRequiredFields.has(fieldMetadataItem.name),
  )
    ? 'required'
    : group.fields.some(({ fieldMetadataItem }) =>
          advisoryFields.has(fieldMetadataItem.name),
        )
      ? 'advisory'
      : undefined;

  return (
    <FieldsWidgetGroupContainer
      title={group.name}
      filledCount={filledCount}
      totalCount={group.fields.length}
      defaultExpanded={defaultExpanded}
      marker={marker}
    >
      <StyledPropertyBox>
        <FieldsWidgetFieldList
          fields={group.fields}
          instanceId={instanceId}
          missingRequiredFields={missingRequiredFields}
          advisoryFields={advisoryFields}
        />
      </StyledPropertyBox>
    </FieldsWidgetGroupContainer>
  );
};
