import { useNumberFormat } from '@/localization/hooks/useNumberFormat';
import { useNumberFieldDisplay } from '@/object-record/record-field/ui/meta-types/hooks/useNumberFieldDisplay';
import { isPrecaturYearField } from '@/precatur-fields/utils/isPrecaturYearField';
import { NumberDisplay } from '@/ui/field/display/components/NumberDisplay';
import { formatToShortNumber, isDefined } from 'twenty-shared/utils';

export const NumberFieldDisplay = () => {
  const { fieldValue, fieldDefinition } = useNumberFieldDisplay();
  const type = fieldDefinition.metadata.settings?.type;
  const decimals = fieldDefinition.metadata.settings?.decimals;
  const { formatNumber } = useNumberFormat();

  if (!isDefined(fieldValue)) {
    return <NumberDisplay value={null} />;
  }

  const numericValue = Number(fieldValue);
  let formattedValue: string;

  // Precatur: ano aparece como "2029", sem separador de milhar
  if (isPrecaturYearField(fieldDefinition.metadata.fieldName)) {
    formattedValue = String(Math.trunc(numericValue));
  } else if (type === 'percentage') {
    formattedValue = `${formatNumber(numericValue * 100, { decimals })}%`;
  } else if (type === 'shortNumber') {
    formattedValue = formatToShortNumber(numericValue);
  } else {
    formattedValue = formatNumber(numericValue, { decimals });
  }

  return <NumberDisplay value={formattedValue} />;
};
