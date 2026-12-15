import { useContext } from 'react';

import { useNumberFormat } from '@/localization/hooks/useNumberFormat';
import { FieldContext } from '@/object-record/record-field/ui/contexts/FieldContext';
import { useRecordFieldValue } from '@/object-record/record-store/hooks/useRecordFieldValue';
import { getPrecaturFieldCopyText } from '@/precatur-fields/utils/getPrecaturFieldCopyText';

// Precatur: texto do botão de copiar do campo em foco (null = sem botão)
export const usePrecaturFieldCopyText = (): string | null => {
  const { fieldDefinition, recordId } = useContext(FieldContext);
  const { formatNumber } = useNumberFormat();

  const fieldValue = useRecordFieldValue<unknown>(
    recordId,
    fieldDefinition.metadata.fieldName,
    fieldDefinition,
  );

  return getPrecaturFieldCopyText({
    fieldDefinition,
    fieldValue,
    formatNumber,
  });
};
