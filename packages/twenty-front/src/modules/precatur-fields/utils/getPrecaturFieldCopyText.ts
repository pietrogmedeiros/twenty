import { isNonEmptyString } from '@sniptt/guards';
import { isDefined } from 'twenty-shared/utils';

import { isPrecaturYearField } from '@/precatur-fields/utils/isPrecaturYearField';
import { FieldMetadataType } from '~/generated-metadata/graphql';

type CopyFieldDefinition = {
  type: FieldMetadataType;
  metadata: { fieldName: string; settings?: unknown };
};

type NumberSettings = {
  type?: string | null;
  decimals?: number | null;
} | null;

type FormatNumber = (value: number, options?: { decimals?: number }) => string;

// Moeda copia sempre o valor inteiro com centavos (1.234,56), mesmo quando a
// tela mostra abreviado ("1,2 mil") ou sem casas: é o que serve para colar em
// planilha ou calculadora
const CURRENCY_DEFAULT_DECIMALS = 2;

const toFiniteNumber = (value: unknown): number | null => {
  if (!isDefined(value) || value === '') {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
};

// Precatur: texto que o botão de copiar (ao passar o mouse no card e na
// tabela) leva para a área de transferência: o valor completo no formato de
// número do usuário, sem símbolo de moeda e sem abreviar (cola direto em
// planilha/calculadora). Telefone vai como código do país + número. null = o
// campo não tem botão de copiar (tipo não coberto ou vazio).
export const getPrecaturFieldCopyText = ({
  fieldDefinition,
  fieldValue,
  formatNumber,
}: {
  fieldDefinition: CopyFieldDefinition;
  fieldValue: unknown;
  formatNumber: FormatNumber;
}): string | null => {
  const settings =
    (fieldDefinition.metadata.settings as NumberSettings | undefined) ?? {};
  const decimals = settings.decimals ?? undefined;

  switch (fieldDefinition.type) {
    case FieldMetadataType.TEXT: {
      if (typeof fieldValue !== 'string') {
        return null;
      }

      const text = fieldValue.trim();

      return isNonEmptyString(text) ? text : null;
    }
    case FieldMetadataType.NUMBER: {
      const number = toFiniteNumber(fieldValue);

      if (number === null) {
        return null;
      }

      if (isPrecaturYearField(fieldDefinition.metadata.fieldName)) {
        return String(Math.trunc(number));
      }

      if (settings.type === 'percentage') {
        return `${formatNumber(number * 100, { decimals })}%`;
      }

      return formatNumber(number, { decimals });
    }
    case FieldMetadataType.CURRENCY: {
      const amountMicros = toFiniteNumber(
        (fieldValue as { amountMicros?: unknown } | null)?.amountMicros,
      );

      if (amountMicros === null) {
        return null;
      }

      return formatNumber(amountMicros / 1_000_000, {
        decimals: decimals ?? CURRENCY_DEFAULT_DECIMALS,
      });
    }
    case FieldMetadataType.PHONES: {
      const phones = fieldValue as {
        primaryPhoneCallingCode?: string | null;
        primaryPhoneNumber?: string | null;
      } | null;
      const number = phones?.primaryPhoneNumber?.trim() ?? '';

      return isNonEmptyString(number)
        ? `${phones?.primaryPhoneCallingCode ?? ''}${number}`
        : null;
    }
    case FieldMetadataType.EMAILS: {
      const email = (
        fieldValue as { primaryEmail?: string | null } | null
      )?.primaryEmail?.trim();

      return isNonEmptyString(email) ? email : null;
    }
    default:
      return null;
  }
};
