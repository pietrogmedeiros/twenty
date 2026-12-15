import { isDefined } from 'twenty-shared/utils';

import {
  type PrecaturSharedFieldKind,
  type PrecaturSharedFieldPair,
} from 'src/modules/precatur-shared-fields/constants/precatur-shared-fields.constants';

type RecordValues = Record<string, unknown>;

// Como acertar os dois lados:
// - dealToAnalysis / analysisToDeal: uma pessoa mudou um lado; o outro fica
//   igual (inclusive quando ela apagou o valor)
// - preferAnalysis: a análise passou a ser a mais recente do negócio (criada,
//   ligada a ele, restaurada). Lado vazio recebe do outro; os dois preenchidos
//   e diferentes: vale a análise (vem da calculadora)
// - preferDeal: a análise mais recente mudou porque outra saiu (apagada,
//   ligada a outro negócio). Lado vazio recebe do outro; os dois preenchidos e
//   diferentes: vale o negócio (era o valor em uso)
export type PrecaturSharedFieldSyncMode =
  | 'dealToAnalysis'
  | 'analysisToDeal'
  | 'preferAnalysis'
  | 'preferDeal';

// Opções aceitas por campo de seleção, de cada lado (sem a entrada: aceita
// qualquer valor)
export type PrecaturSharedFieldAllowedValues = {
  deal: Map<string, Set<string>>;
  analysis: Map<string, Set<string>>;
};

const DEFAULT_CURRENCY_CODE = 'BRL';

const toFiniteNumberOrNull = (value: unknown): number | null => {
  if (!isDefined(value) || value === '') {
    return null;
  }

  const number = Number(value);

  return Number.isFinite(number) ? number : null;
};

const toMultiSelectValues = (value: unknown): string[] =>
  Array.isArray(value)
    ? [
        ...new Set(
          value.filter(
            (item): item is string =>
              typeof item === 'string' && item.length > 0,
          ),
        ),
      ]
    : [];

const toCurrency = (value: unknown) => {
  const currency = (value ?? {}) as {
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
};

const isEmptyValue = (kind: PrecaturSharedFieldKind, value: unknown) =>
  kind === 'multiSelect'
    ? toMultiSelectValues(value).length === 0
    : toCurrency(value).amountMicros === null;

// Forma comparável (o banco devolve micros como texto; seleção vazia pode vir
// como null ou [])
const toComparable = (kind: PrecaturSharedFieldKind, value: unknown) => {
  if (kind === 'multiSelect') {
    return JSON.stringify([...toMultiSelectValues(value)].sort());
  }

  const currency = toCurrency(value);

  // Sem valor, a moeda não importa
  return currency.amountMicros === null ? 'null' : JSON.stringify(currency);
};

// Valor que o destino deve ter para ficar igual à origem. Seleção: só as
// opções que o destino tem; o que a origem não consegue representar (opção
// que só existe no destino) é mantido no destino.
const toTargetValue = ({
  kind,
  sourceValue,
  targetValue,
  sourceAllowed,
  targetAllowed,
}: {
  kind: PrecaturSharedFieldKind;
  sourceValue: unknown;
  targetValue: unknown;
  sourceAllowed: Set<string> | undefined;
  targetAllowed: Set<string> | undefined;
}): unknown => {
  if (kind === 'currency') {
    return toCurrency(sourceValue);
  }

  const copied = toMultiSelectValues(sourceValue).filter(
    (value) => !isDefined(targetAllowed) || targetAllowed.has(value),
  );
  const keptInTarget = isDefined(sourceAllowed)
    ? toMultiSelectValues(targetValue).filter(
        (value) => !sourceAllowed.has(value) && !copied.includes(value),
      )
    : [];
  const values = [...copied, ...keptInTarget];

  return values.length > 0 ? values : null;
};

// O que gravar em cada lado. Só entra o que muda (sem diferença: objetos
// vazios), por isso a cópia de volta não vira laço. fieldNames: em
// dealToAnalysis/analysisToDeal, os campos (do lado de origem) que mudaram.
export const getPrecaturSharedFieldUpdates = ({
  deal,
  analysis,
  pairs,
  mode,
  allowedValues,
  changedFieldNames,
}: {
  deal: RecordValues;
  analysis: RecordValues;
  pairs: readonly PrecaturSharedFieldPair[];
  mode: PrecaturSharedFieldSyncMode;
  allowedValues: PrecaturSharedFieldAllowedValues;
  changedFieldNames?: ReadonlySet<string>;
}): { dealUpdate: RecordValues; analysisUpdate: RecordValues } => {
  const dealUpdate: RecordValues = {};
  const analysisUpdate: RecordValues = {};

  for (const { dealField, analysisField, kind } of pairs) {
    const dealValue = deal[dealField];
    const analysisValue = analysis[analysisField];
    const dealAllowed = allowedValues.deal.get(dealField);
    const analysisAllowed = allowedValues.analysis.get(analysisField);

    let direction: 'toDeal' | 'toAnalysis' | null = null;

    switch (mode) {
      case 'dealToAnalysis':
        direction =
          !isDefined(changedFieldNames) || changedFieldNames.has(dealField)
            ? 'toAnalysis'
            : null;
        break;
      case 'analysisToDeal':
        direction =
          !isDefined(changedFieldNames) || changedFieldNames.has(analysisField)
            ? 'toDeal'
            : null;
        break;
      case 'preferAnalysis':
        direction = isEmptyValue(kind, analysisValue) ? 'toAnalysis' : 'toDeal';
        break;
      case 'preferDeal':
        direction = isEmptyValue(kind, dealValue) ? 'toDeal' : 'toAnalysis';
        break;
    }

    if (direction === 'toAnalysis') {
      const value = toTargetValue({
        kind,
        sourceValue: dealValue,
        targetValue: analysisValue,
        sourceAllowed: dealAllowed,
        targetAllowed: analysisAllowed,
      });

      if (toComparable(kind, value) !== toComparable(kind, analysisValue)) {
        analysisUpdate[analysisField] = value;
      }
    }

    if (direction === 'toDeal') {
      const value = toTargetValue({
        kind,
        sourceValue: analysisValue,
        targetValue: dealValue,
        sourceAllowed: analysisAllowed,
        targetAllowed: dealAllowed,
      });

      if (toComparable(kind, value) !== toComparable(kind, dealValue)) {
        dealUpdate[dealField] = value;
      }
    }
  }

  return { dealUpdate, analysisUpdate };
};
