import { isNonEmptyString } from '@sniptt/guards';
import { isDefined } from 'twenty-shared/utils';

import {
  PRECATUR_DEAL_SUMMARY_ANALYSIS_DEAL_FIELD,
  PRECATUR_DEAL_SUMMARY_ANALYSIS_FIELD_NAMES,
} from 'src/modules/precatur-deal-summary/constants/precatur-deal-summary.constants';

type AnalysisEvent = {
  workspaceMemberId?: string;
  properties: {
    before?: Record<string, unknown> | null;
    after?: Record<string, unknown> | null;
    diff?: Record<string, unknown> | null;
  };
};

// Campos da análise que, quando mudam, mudam o resumo do negócio: os
// espelhados, o vínculo com o negócio e a data de criação (vale a análise
// mais recente do negócio)
const RELEVANT_ANALYSIS_FIELDS = new Set<string>([
  ...PRECATUR_DEAL_SUMMARY_ANALYSIS_FIELD_NAMES,
  PRECATUR_DEAL_SUMMARY_ANALYSIS_DEAL_FIELD,
  'negociacao',
  'createdAt',
  'deletedAt',
]);

// Negócios cujo resumo precisa ser recalculado depois de um lote de eventos
// da análise, com quem disparou (o último evento de cada negócio). Sem diff
// (criada, apagada, restaurada, destruída): sempre recalcula. Mudou de negócio:
// recalcula o antigo e o novo.
export const getPrecaturDealSummaryAffectedDealIds = (
  events: AnalysisEvent[],
): Map<string, string | undefined> => {
  const actorByDealId = new Map<string, string | undefined>();

  for (const event of events) {
    const { before, after, diff } = event.properties;

    if (
      isDefined(diff) &&
      !Object.keys(diff).some((field) => RELEVANT_ANALYSIS_FIELDS.has(field))
    ) {
      continue;
    }

    for (const record of [before, after]) {
      const dealId = record?.[PRECATUR_DEAL_SUMMARY_ANALYSIS_DEAL_FIELD];

      if (isNonEmptyString(dealId)) {
        actorByDealId.set(dealId, event.workspaceMemberId);
      }
    }
  }

  return actorByDealId;
};
