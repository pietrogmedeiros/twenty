import { type DateFormat } from '@/localization/constants/DateFormat';
import { type NumberFormat } from '@/localization/constants/NumberFormat';
import { type TimeFormat } from '@/localization/constants/TimeFormat';
import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';
import {
  type FieldCurrencyMetadata,
  type FieldDateMetadataSettings,
  type FieldNumberMetadata,
} from '@/object-record/record-field/ui/types/FieldMetadata';
import { t } from '@lingui/core/macro';
import { type Locale } from 'date-fns';
import { FieldMetadataType } from 'twenty-shared/types';
import { formatToShortNumber, isDefined } from 'twenty-shared/utils';
import {
  DEFAULT_DECIMAL_VALUE,
  formatNumber,
} from '~/utils/format/formatNumber';
import { formatDateString } from '~/utils/string/formatDateString';
import { formatDateTimeString } from '~/utils/string/formatDateTimeString';

// Preferências do usuário (as mesmas que a página do registro usa) para formatar
// números, datas e horas do Histórico.
export type TimelineDiffValueFormatOptions = {
  dateFormat: DateFormat;
  timeFormat: TimeFormat;
  timeZone: string;
  numberFormat: NumberFormat;
  localeCatalog: Locale;
};

type CurrencyDiffValue = {
  amountMicros?: number | string | null;
  currencyCode?: string | null;
};

const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// Moeda sem valor (ex.: { amountMicros: null, currencyCode: 'BRL' }) conta como
// vazia: o código da moeda sozinho não é um valor.
export const isTimelineDiffValueEmpty = (
  value: unknown,
  fieldType?: FieldMetadataType,
): boolean => {
  if (value === null || value === undefined || value === '') {
    return true;
  }

  if (fieldType === FieldMetadataType.CURRENCY && isPlainObject(value)) {
    return isTimelineDiffValueEmpty(value.amountMicros);
  }

  if (Array.isArray(value)) {
    return value.length === 0;
  }

  if (isPlainObject(value)) {
    return Object.values(value).every((item) => isTimelineDiffValueEmpty(item));
  }

  return false;
};

const getOptionLabel = (
  fieldMetadataItem: FieldMetadataItem,
  optionValue: unknown,
): string => {
  const option = fieldMetadataItem.options?.find(
    (candidate) => candidate.value === optionValue,
  );

  return option?.label ?? String(optionValue);
};

const toFiniteNumber = (value: unknown): number | undefined => {
  if (typeof value === 'number') {
    return Number.isFinite(value) ? value : undefined;
  }

  if (typeof value === 'string' && value.trim() !== '') {
    const parsedValue = Number(value);

    return Number.isFinite(parsedValue) ? parsedValue : undefined;
  }

  return undefined;
};

// Mesma regra do NumberFieldDisplay (porcentagem, número curto, casas decimais).
const formatNumberValue = (
  fieldMetadataItem: FieldMetadataItem,
  value: unknown,
  { numberFormat }: TimelineDiffValueFormatOptions,
): string | undefined => {
  const numericValue = toFiniteNumber(value);

  if (!isDefined(numericValue)) {
    return undefined;
  }

  const settings = fieldMetadataItem.settings as
    | FieldNumberMetadata['settings']
    | null
    | undefined;
  const decimals = settings?.decimals;

  if (settings?.type === 'percentage') {
    return `${formatNumber(numericValue * 100, { format: numberFormat, decimals })}%`;
  }

  if (settings?.type === 'shortNumber') {
    return formatToShortNumber(numericValue);
  }

  return formatNumber(numericValue, { format: numberFormat, decimals });
};

const getCurrencySymbol = (currencyCode: string, localeCode?: string) => {
  try {
    const currencyPart = new Intl.NumberFormat(localeCode, {
      style: 'currency',
      currency: currencyCode,
      currencyDisplay: 'narrowSymbol',
    })
      .formatToParts(0)
      .find((part) => part.type === 'currency');

    return currencyPart?.value ?? currencyCode;
  } catch {
    return currencyCode;
  }
};

// Mesma regra do CurrencyDisplay (formato curto/completo e casas decimais). Lá o
// símbolo é um ícone; aqui vira texto ("R$") para quebrar de linha junto.
const formatCurrencyValue = (
  fieldMetadataItem: FieldMetadataItem,
  value: unknown,
  { numberFormat, localeCatalog }: TimelineDiffValueFormatOptions,
): string | undefined => {
  if (!isPlainObject(value)) {
    return undefined;
  }

  const currency = value as CurrencyDiffValue;
  const amountMicros = toFiniteNumber(currency.amountMicros);

  if (!isDefined(amountMicros)) {
    return undefined;
  }

  const amount = amountMicros / 1_000_000;

  const settings = fieldMetadataItem.settings as
    | FieldCurrencyMetadata['settings']
    | null
    | undefined;
  const format = settings?.format;
  const decimals = settings?.decimals ?? DEFAULT_DECIMAL_VALUE;

  const amountText =
    !isDefined(format) || format === 'short'
      ? formatToShortNumber(amount)
      : formatNumber(amount, { format: numberFormat, decimals });

  if (
    typeof currency.currencyCode !== 'string' ||
    currency.currencyCode === ''
  ) {
    return amountText;
  }

  return `${getCurrencySymbol(currency.currencyCode, localeCatalog.code)} ${amountText}`;
};

// DATE é "aaaa-mm-dd" sem fuso: formata em UTC, como o DateDisplay, senão o dia
// volta um (UTC-3). DATE_TIME usa o fuso do usuário, como o DateTimeDisplay.
const formatDateValue = (
  fieldMetadataItem: FieldMetadataItem,
  value: unknown,
  withTime: boolean,
  {
    dateFormat,
    timeFormat,
    timeZone,
    localeCatalog,
  }: TimelineDiffValueFormatOptions,
): string | undefined => {
  if (typeof value !== 'string' || value === '') {
    return undefined;
  }

  const dateFieldSettings = (fieldMetadataItem.settings ?? undefined) as
    | FieldDateMetadataSettings
    | undefined;

  try {
    const formattedDate = withTime
      ? formatDateTimeString({
          value,
          timeZone,
          dateFormat,
          timeFormat,
          dateFieldSettings,
          localeCatalog,
        })
      : formatDateString({
          value,
          timeZone: 'UTC',
          dateFormat,
          dateFieldSettings,
          localeCatalog,
        });

    return formattedDate === '' ? value : formattedDate;
  } catch {
    // Data inválida: mostra o valor cru em vez de quebrar o Histórico.
    return value;
  }
};

// Devolve o valor como TEXTO SIMPLES (que quebra de linha normalmente), para os tipos
// comuns, com a mesma formatação da página do registro. Devolve undefined para tipos
// complexos: ali o chamador usa o componente padrão do campo (FieldDisplay).
export const getTimelineDiffValueText = ({
  fieldMetadataItem,
  value,
  formatOptions,
}: {
  fieldMetadataItem: FieldMetadataItem;
  value: unknown;
  formatOptions: TimelineDiffValueFormatOptions;
}): string | undefined => {
  switch (fieldMetadataItem.type) {
    case FieldMetadataType.SELECT:
      return typeof value === 'string'
        ? getOptionLabel(fieldMetadataItem, value)
        : undefined;
    case FieldMetadataType.MULTI_SELECT:
      return Array.isArray(value)
        ? value
            .map((item) => getOptionLabel(fieldMetadataItem, item))
            .join(', ')
        : undefined;
    case FieldMetadataType.TEXT:
      return typeof value === 'string' ? value : undefined;
    case FieldMetadataType.NUMBER:
      return formatNumberValue(fieldMetadataItem, value, formatOptions);
    case FieldMetadataType.BOOLEAN:
      return typeof value === 'boolean' ? (value ? t`Yes` : t`No`) : undefined;
    case FieldMetadataType.DATE:
      return formatDateValue(fieldMetadataItem, value, false, formatOptions);
    case FieldMetadataType.DATE_TIME:
      return formatDateValue(fieldMetadataItem, value, true, formatOptions);
    case FieldMetadataType.CURRENCY:
      return formatCurrencyValue(fieldMetadataItem, value, formatOptions);
    default:
      return undefined;
  }
};
