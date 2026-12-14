import { isDefined } from 'twenty-shared/utils';

import {
  PRECATUR_DEAL_SUMMARY_MIRROR_FIELDS,
  type PrecaturDealSummaryFieldKind,
  type PrecaturDealSummaryMirrorField,
} from 'src/modules/precatur-deal-summary/constants/precatur-deal-summary.constants';

type RecordValues = Record<string, unknown>;

const DEFAULT_CURRENCY_CODE = 'BRL';

// Número de verdade ou vazio (nunca NaN gravado no negócio)
const toFiniteNumberOrNull = (value: unknown): number | null => {
  if (!isDefined(value) || value === '') {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
};

// Valor que o negócio deve ter, a partir do valor da análise (sem análise:
// vazio). Moeda e texto rico são campos compostos: o vazio também é composto.
const toDealValue = (
  kind: PrecaturDealSummaryFieldKind,
  analysisValue: unknown,
): unknown => {
  switch (kind) {
    case 'currency': {
      const currency = (analysisValue ?? {}) as {
        amountMicros?: number | string | null;
        currencyCode?: string | null;
      };

      return {
        amountMicros: toFiniteNumberOrNull(currency.amountMicros),
        currencyCode:
          isDefined(currency.currencyCode) && currency.currencyCode !== ''
            ? currency.currencyCode
            : DEFAULT_CURRENCY_CODE,
      };
    }
    case 'richText': {
      const richText = (analysisValue ?? {}) as {
        blocknote?: string | null;
        markdown?: string | null;
      };

      return {
        blocknote: richText.blocknote ?? null,
        markdown: richText.markdown ?? null,
      };
    }
    case 'multiSelect': {
      // Etiquetas sem repetição e em ordem fixa; nenhuma = vazio
      const tags = Array.isArray(analysisValue)
        ? [
            ...new Set(
              analysisValue.filter(
                (tag): tag is string => typeof tag === 'string' && tag !== '',
              ),
            ),
          ].sort()
        : [];

      return tags.length > 0 ? tags : null;
    }
    case 'number':
      return toFiniteNumberOrNull(analysisValue);
    case 'text':
      return isDefined(analysisValue) && analysisValue !== ''
        ? String(analysisValue)
        : null;
  }
};

// Forma comparável (o banco devolve micros como texto, o texto rico vazio
// pode vir como null ou como {blocknote: null, markdown: null}...)
const toComparable = (
  kind: PrecaturDealSummaryFieldKind,
  value: unknown,
): string => {
  const normalized = toDealValue(kind, value) as
    | Record<string, unknown>
    | string
    | number
    | null;

  if (kind === 'currency') {
    const { amountMicros } = normalized as { amountMicros: number | null };

    // Sem valor, a moeda não importa
    return amountMicros === null ? 'null' : JSON.stringify(normalized);
  }

  if (kind === 'richText') {
    const { blocknote, markdown } = normalized as {
      blocknote: string | null;
      markdown: string | null;
    };
    const isEmpty =
      (blocknote ?? '').trim() === '' && (markdown ?? '').trim() === '';

    return isEmpty ? 'null' : JSON.stringify(normalized);
  }

  return JSON.stringify(normalized);
};

// Campos espelhados que mudam no negócio para ficar igual à análise. Sem
// diferença: objeto vazio (nada a gravar). mirrorFields: só os que existem
// nos dois objetos deste workspace (padrão: todos).
export const getPrecaturDealSummaryUpdate = (
  deal: RecordValues,
  analysis: RecordValues | null,
  mirrorFields: readonly PrecaturDealSummaryMirrorField[] = PRECATUR_DEAL_SUMMARY_MIRROR_FIELDS,
): RecordValues => {
  const update: RecordValues = {};

  for (const { analysisField, dealField, kind } of mirrorFields) {
    const analysisValue = isDefined(analysis) ? analysis[analysisField] : null;

    if (
      toComparable(kind, analysisValue) !== toComparable(kind, deal[dealField])
    ) {
      update[dealField] = toDealValue(kind, analysisValue);
    }
  }

  return update;
};
