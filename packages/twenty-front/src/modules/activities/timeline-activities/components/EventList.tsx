import { styled } from '@linaria/react';
import { t } from '@lingui/core/macro';
import { type ReactElement } from 'react';

import { EventsGroup } from '@/activities/timeline-activities/components/EventsGroup';
import { TimelineEmptyPlaceholder } from '@/activities/timeline-activities/components/TimelineEmptyPlaceholder';
import { type TimelineActivity } from '@/activities/timeline-activities/types/TimelineActivity';
import { filterOutInvalidTimelineActivities } from '@/activities/timeline-activities/utils/filterOutInvalidTimelineActivities';
import { formatTimelineDayLabel } from '@/activities/timeline-activities/utils/formatTimelineDayLabel';
import { getVisibleTimelineDiffEntries } from '@/activities/timeline-activities/utils/getVisibleTimelineDiffEntries';
import { groupEventsByDay } from '@/activities/timeline-activities/utils/groupEventsByDay';
import { type ActivityTargetableObject } from '@/activities/types/ActivityTargetableEntity';
import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { useObjectMetadataItems } from '@/object-metadata/hooks/useObjectMetadataItems';
import { ScrollWrapper } from '@/ui/utilities/scroll/components/ScrollWrapper';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { isDefined } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme-constants';
import { dateLocaleState } from '~/localization/states/dateLocaleState';

type EventListProps = {
  targetableObject: ActivityTargetableObject;
  title: string;
  events: TimelineActivity[];
  button?: ReactElement | false;
};

const StyledTimelineContainer = styled.div`
  align-items: center;
  align-self: stretch;

  display: flex;
  flex: 1 0 0;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[1]};
  justify-content: flex-start;
`;

export const EventList = ({ events, targetableObject }: EventListProps) => {
  const mainObjectMetadataItem = useObjectMetadataItem({
    objectNameSingular: targetableObject.targetObjectNameSingular,
  }).objectMetadataItem;

  const { objectMetadataItems } = useObjectMetadataItems();

  const filteredEvents = filterOutInvalidTimelineActivities(
    events,
    targetableObject.targetObjectNameSingular,
    objectMetadataItems,
  );

  // Alteração do próprio registro que só mexeu em campos de controle do sistema
  // (ex.: "Atualizado por") não diz nada ao usuário: some do Histórico. Eventos
  // antigos de nota/tarefa ("linked-note.updated") não são do próprio registro.
  const visibleEvents = filteredEvents.filter(
    (event) =>
      !(
        event.name.endsWith('.updated') &&
        !event.name.startsWith('linked-') &&
        !isDefined(event.linkedObjectMetadataId) &&
        getVisibleTimelineDiffEntries(event.properties?.diff).length === 0
      ),
  );

  const { localeCatalog } = useAtomStateValue(dateLocaleState);

  const todayLabel = t`Today`;
  const yesterdayLabel = t`Yesterday`;

  // Se o filtro escondeu tudo o que foi carregado, mostra o estado vazio em vez
  // de uma lista em branco. O carregador de "mais eventos" fica no TimelineCard,
  // logo abaixo, então a rolagem infinita continua funcionando.
  if (visibleEvents.length === 0) {
    return <TimelineEmptyPlaceholder />;
  }

  const groupedEvents = groupEventsByDay(visibleEvents);

  return (
    <ScrollWrapper
      componentInstanceId={`scroll-wrapper-event-list-${targetableObject.id}`}
    >
      <StyledTimelineContainer>
        {groupedEvents.map((group) => (
          <EventsGroup
            mainObjectMetadataItem={mainObjectMetadataItem}
            key={group.dayKey}
            group={group}
            dayLabel={formatTimelineDayLabel({
              date: group.date,
              localeCode: localeCatalog?.code,
              todayLabel,
              yesterdayLabel,
            })}
          />
        ))}
      </StyledTimelineContainer>
    </ScrollWrapper>
  );
};
