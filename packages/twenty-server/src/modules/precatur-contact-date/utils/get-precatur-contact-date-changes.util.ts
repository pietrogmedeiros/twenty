import { isDefined } from 'twenty-shared/utils';

import {
  PRECATUR_CONTACT_DATE_FIELD_NAME,
  PRECATUR_CONTACT_DONE_FIELD_NAME,
} from 'src/modules/precatur-contact-date/constants/precatur-contact-date.constants';

type ContactDateEvent = {
  workspaceMemberId?: string | null;
  properties: {
    before?: Record<string, unknown>;
    after?: Record<string, unknown>;
    diff?: Record<string, unknown>;
  };
};

export type PrecaturContactDateChange = {
  recordId: string;
  actorMemberId?: string;
  // stamp: grava o momento em "Data do contato"; clear: apaga a data
  action: 'stamp' | 'clear';
  at: Date;
};

const getEventDate = (value: unknown, fallback: Date) => {
  if (typeof value !== 'string' && !(value instanceof Date)) {
    return fallback;
  }

  const date = new Date(value);

  return Number.isNaN(date.getTime()) ? fallback : date;
};

// Marcou "Contato realizado" (não → sim) sem data → grava o momento da
// mudança. Desmarcou (sim → não) → apaga a data. Data preenchida à mão (antes
// ou na mesma edição) é mantida. Serve para criação (sem "before"/"diff") e
// edição.
export const getPrecaturContactDateChanges = (
  events: ContactDateEvent[],
  now: Date = new Date(),
): PrecaturContactDateChange[] => {
  const changes: PrecaturContactDateChange[] = [];

  for (const event of events) {
    const { before, after, diff } = event.properties;
    const recordId = after?.id;

    if (!isDefined(after) || typeof recordId !== 'string') {
      continue;
    }

    // Edição que não mexeu no "Contato realizado"
    if (isDefined(diff) && !isDefined(diff[PRECATUR_CONTACT_DONE_FIELD_NAME])) {
      continue;
    }

    const wasDone = before?.[PRECATUR_CONTACT_DONE_FIELD_NAME] === true;
    const isDone = after[PRECATUR_CONTACT_DONE_FIELD_NAME] === true;
    const hasDate = isDefined(after[PRECATUR_CONTACT_DATE_FIELD_NAME]);
    const actorMemberId = event.workspaceMemberId ?? undefined;

    if (isDone && !wasDone && !hasDate) {
      changes.push({
        recordId,
        actorMemberId,
        action: 'stamp',
        at: getEventDate(after.updatedAt, now),
      });
    } else if (
      !isDone &&
      wasDone &&
      hasDate &&
      !isDefined(diff?.[PRECATUR_CONTACT_DATE_FIELD_NAME])
    ) {
      changes.push({ recordId, actorMemberId, action: 'clear', at: now });
    }
  }

  return changes;
};
