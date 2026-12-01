import { TIMELINE_STAGE_FIELD_NAME } from '@/activities/timeline-activities/constants/TimelineStageFieldName';
import { i18n, type MessageDescriptor } from '@lingui/core';
import { msg, t } from '@lingui/core/macro';
import { parseTimelineActivityAction } from 'twenty-shared/timeline';

type GetTimelineEventTitleArgs = {
  eventName: string;
  // null = o evento é do próprio registro; senão, o objeto vinculado
  linkedObjectNameSingular: string | null;
  changedFieldNames: string[];
};

const SAME_RECORD_TITLES: Record<string, MessageDescriptor> = {
  created: msg`Record created`,
  deleted: msg`Record deleted`,
  restored: msg`Record restored`,
};

// Uma frase inteira por ação (e não "substantivo + verbo"), para cada idioma
// poder concordar o gênero ("Nota criada", "Tarefa criada")
const ACTIVITY_TITLES: Record<
  string,
  { byAction: Record<string, MessageDescriptor>; fallback: MessageDescriptor }
> = {
  note: {
    byAction: {
      created: msg`Note created`,
      updated: msg`Note updated`,
      deleted: msg`Note deleted`,
      restored: msg`Note restored`,
      linked: msg`Note linked`,
    },
    fallback: msg`Note linked`,
  },
  task: {
    byAction: {
      created: msg`Task created`,
      updated: msg`Task updated`,
      deleted: msg`Task deleted`,
      restored: msg`Task restored`,
      linked: msg`Task linked`,
    },
    fallback: msg`Task linked`,
  },
};

const LINKED_RECORD_TITLES: Record<string, MessageDescriptor> = {
  created: msg`Linked record created`,
  updated: msg`Linked record updated`,
  deleted: msg`Linked record deleted`,
  restored: msg`Linked record restored`,
  linked: msg`Linked record`,
};

// Eventos antigos (sem linkedObjectMetadataId) trazem o objeto vinculado no nome:
// "linked-note.created" -> "note".
const getLegacyLinkedObjectNameSingular = (
  eventName: string,
): string | null => {
  const [objectPart] = eventName.split('.');

  return objectPart.startsWith('linked-')
    ? objectPart.replace('linked-', '')
    : null;
};

// Título do cartão no Histórico, no estilo do Bitrix: diz o que aconteceu
// ("Etapa alterada", "Tarefa criada"); a hora e o autor ficam ao lado.
export const getTimelineEventTitle = ({
  eventName,
  linkedObjectNameSingular: linkedObjectNameSingularFromMetadata,
  changedFieldNames,
}: GetTimelineEventTitleArgs): string => {
  const action = parseTimelineActivityAction(eventName);

  const linkedObjectNameSingular =
    linkedObjectNameSingularFromMetadata ??
    getLegacyLinkedObjectNameSingular(eventName);

  if (linkedObjectNameSingular === null) {
    if (action === 'updated') {
      if (changedFieldNames.includes(TIMELINE_STAGE_FIELD_NAME)) {
        return t`Stage changed`;
      }

      return changedFieldNames.length > 1
        ? t`Fields changed`
        : t`Field changed`;
    }

    return i18n._(SAME_RECORD_TITLES[action] ?? msg`Record updated`);
  }

  const activityTitles = ACTIVITY_TITLES[linkedObjectNameSingular];

  if (activityTitles !== undefined) {
    return i18n._(activityTitles.byAction[action] ?? activityTitles.fallback);
  }

  if (linkedObjectNameSingular === 'message') {
    return t`Email linked`;
  }

  if (linkedObjectNameSingular === 'calendarEvent') {
    return t`Event linked`;
  }

  return i18n._(LINKED_RECORD_TITLES[action] ?? msg`Linked record`);
};
