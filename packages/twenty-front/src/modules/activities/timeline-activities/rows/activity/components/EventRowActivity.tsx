import { t } from '@lingui/core/macro';

import { type EventRowDynamicComponentProps } from '@/activities/timeline-activities/rows/components/EventRowDynamicComponent.types';
import { StyledEventRowLinkedRecord } from '@/activities/timeline-activities/rows/components/EventRowStyles';
import { isTimelineActivityWithLinkedRecord } from '@/activities/timeline-activities/types/TimelineActivity';
import { useGetRecordFromCache } from '@/object-record/cache/hooks/useGetRecordFromCache';
import { useOpenRecordInSidePanel } from '@/side-panel/hooks/useOpenRecordInSidePanel';
import { isNonEmptyString } from '@sniptt/guards';
import { type CoreObjectNameSingular } from 'twenty-shared/types';

type EventRowActivityProps = EventRowDynamicComponentProps;

// Corpo do cartão ("Tarefa criada"): só o título da tarefa/nota, clicável.
export const EventRowActivity = ({
  event,
  objectNameSingular,
}: EventRowActivityProps & { objectNameSingular: CoreObjectNameSingular }) => {
  if (!isTimelineActivityWithLinkedRecord(event)) {
    throw new Error('Could not find linked record id for event');
  }

  const getActivityFromCache = useGetRecordFromCache({
    objectNameSingular,
    recordGqlFields: {
      id: true,
      title: true,
    },
  });

  const activityInStore = getActivityFromCache(event.linkedRecordId);

  const computeActivityTitle = () => {
    if (isNonEmptyString(activityInStore?.title)) {
      return activityInStore?.title;
    }

    if (isNonEmptyString(event.linkedRecordCachedName)) {
      return event.linkedRecordCachedName;
    }

    return t`Untitled`;
  };

  const { openRecordInSidePanel } = useOpenRecordInSidePanel();

  return (
    <StyledEventRowLinkedRecord
      onClick={() =>
        openRecordInSidePanel({
          recordId: event.linkedRecordId,
          objectNameSingular,
        })
      }
    >
      {computeActivityTitle()}
    </StyledEventRowLinkedRecord>
  );
};
