import { isNonEmptyString } from '@sniptt/guards';
import { isDefined } from 'twenty-shared/utils';

import {
  PRECATUR_SHARED_FIELDS_ANALYSIS_DEAL_FIELD,
  type PrecaturSharedFieldPair,
} from 'src/modules/precatur-shared-fields/constants/precatur-shared-fields.constants';
import { type PrecaturSharedFieldSyncMode } from 'src/modules/precatur-shared-fields/utils/get-precatur-shared-field-updates.util';

type RecordValues = Record<string, unknown>;

export type PrecaturSharedFieldEvent = {
  workspaceMemberId?: string;
  properties: {
    before?: RecordValues | null;
    after?: RecordValues | null;
    diff?: RecordValues | null;
  };
};

export type PrecaturSharedFieldEventAction =
  | 'created'
  | 'updated'
  | 'deleted'
  | 'restored'
  | 'destroyed';

export type PrecaturSharedFieldSyncRequest = {
  dealId: string;
  mode: PrecaturSharedFieldSyncMode;
  actorMemberId: string | undefined;
  // Copiar da análise só vale se ela for a mais recente do negócio
  analysisId?: string;
  // dealToAnalysis / analysisToDeal: campos (da origem) que mudaram e o valor
  // que eles tinham depois do evento. Se a origem já tem outro valor quando
  // chega a vez do evento, ele foi superado (um evento mais novo cuida).
  changedFieldNames?: Set<string>;
  sourceValues?: RecordValues;
};

// Campos que mudaram: os citados no diff e, por garantia, os que diferem entre
// antes e depois (o diff nem sempre traz tudo)
const getChangedFieldNames = (
  fieldNames: string[],
  { before, after, diff }: PrecaturSharedFieldEvent['properties'],
): Set<string> => {
  const changed = new Set<string>();

  for (const fieldName of fieldNames) {
    if (
      isDefined(diff) &&
      Object.prototype.hasOwnProperty.call(diff, fieldName)
    ) {
      changed.add(fieldName);
      continue;
    }

    if (
      isDefined(before) &&
      isDefined(after) &&
      Object.prototype.hasOwnProperty.call(after, fieldName) &&
      JSON.stringify(before[fieldName] ?? null) !==
        JSON.stringify(after[fieldName] ?? null)
    ) {
      changed.add(fieldName);
    }
  }

  return changed;
};

const pickValues = (
  record: RecordValues | null | undefined,
  fieldNames: Set<string>,
): RecordValues =>
  Object.fromEntries(
    [...fieldNames].map((fieldName) => [
      fieldName,
      record?.[fieldName] ?? null,
    ]),
  );

const getDealId = (record: RecordValues | null | undefined) => {
  const dealId = record?.[PRECATUR_SHARED_FIELDS_ANALYSIS_DEAL_FIELD];

  return isNonEmptyString(dealId) ? dealId : undefined;
};

// Eventos do NEGÓCIO: pessoa (ou integração) mudou um campo compartilhado →
// copia para a análise mais recente. Negócio criado não tem análise ainda.
export const getPrecaturSharedFieldDealSyncRequests = ({
  action,
  events,
  pairs,
}: {
  action: PrecaturSharedFieldEventAction;
  events: PrecaturSharedFieldEvent[];
  pairs: readonly PrecaturSharedFieldPair[];
}): PrecaturSharedFieldSyncRequest[] => {
  if (action !== 'updated') {
    return [];
  }

  const dealFieldNames = pairs.map(({ dealField }) => dealField);

  return events.flatMap((event) => {
    const dealId = event.properties.after?.id ?? event.properties.before?.id;
    const changedFieldNames = getChangedFieldNames(
      dealFieldNames,
      event.properties,
    );

    if (!isNonEmptyString(dealId) || changedFieldNames.size === 0) {
      return [];
    }

    return [
      {
        dealId,
        mode: 'dealToAnalysis' as const,
        actorMemberId: event.workspaceMemberId,
        changedFieldNames,
        sourceValues: pickValues(event.properties.after, changedFieldNames),
      },
    ];
  });
};

// Eventos da ANÁLISE:
// - criada → ela é a mais recente; com os dois lados preenchidos vale ela,
//   que vem da calculadora (preferAnalysis)
// - restaurada, ou ligada/adotada por um negócio → vale o negócio; a análise
//   pode trazer valor velho ou de outro caso (preferDeal)
// - ligada a outro negócio → o antigo acerta com a que sobrou (preferDeal)
// - campo compartilhado mudou → copia para o negócio (analysisToDeal)
// - apagada / destruída → o negócio acerta com a que sobrou (preferDeal)
// Em todos, o lado vazio recebe do outro.
export const getPrecaturSharedFieldAnalysisSyncRequests = ({
  action,
  events,
  pairs,
}: {
  action: PrecaturSharedFieldEventAction;
  events: PrecaturSharedFieldEvent[];
  pairs: readonly PrecaturSharedFieldPair[];
}): PrecaturSharedFieldSyncRequest[] => {
  const analysisFieldNames = pairs.map(({ analysisField }) => analysisField);
  const requests: PrecaturSharedFieldSyncRequest[] = [];

  for (const event of events) {
    const { before, after } = event.properties;
    const actorMemberId = event.workspaceMemberId;
    const analysisId = (after?.id ?? before?.id) as string | undefined;

    switch (action) {
      case 'created':
      case 'restored': {
        const dealId = getDealId(after);

        if (isDefined(dealId)) {
          requests.push({
            dealId,
            mode: action === 'created' ? 'preferAnalysis' : 'preferDeal',
            actorMemberId,
            analysisId,
          });
        }
        break;
      }
      case 'deleted':
      case 'destroyed': {
        const dealId = getDealId(before) ?? getDealId(after);

        if (isDefined(dealId)) {
          requests.push({ dealId, mode: 'preferDeal', actorMemberId });
        }
        break;
      }
      case 'updated': {
        const previousDealId = getDealId(before);
        const currentDealId = getDealId(after);

        if (isDefined(before) && previousDealId !== currentDealId) {
          if (isDefined(previousDealId)) {
            requests.push({
              dealId: previousDealId,
              mode: 'preferDeal',
              actorMemberId,
            });
          }

          if (isDefined(currentDealId)) {
            requests.push({
              dealId: currentDealId,
              mode: 'preferDeal',
              actorMemberId,
              analysisId,
            });
          }
          break;
        }

        const changedFieldNames = getChangedFieldNames(
          analysisFieldNames,
          event.properties,
        );

        if (isDefined(currentDealId) && changedFieldNames.size > 0) {
          requests.push({
            dealId: currentDealId,
            mode: 'analysisToDeal',
            actorMemberId,
            analysisId,
            changedFieldNames,
            sourceValues: pickValues(after, changedFieldNames),
          });
        }
        break;
      }
    }
  }

  return requests;
};
