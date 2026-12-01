import { styled } from '@linaria/react';

import { EventFieldDiffContainer } from '@/activities/timeline-activities/rows/main-object/components/EventFieldDiffContainer';
import { type TimelineActivity } from '@/activities/timeline-activities/types/TimelineActivity';
import { getVisibleTimelineDiffEntries } from '@/activities/timeline-activities/utils/getVisibleTimelineDiffEntries';
import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { themeCssVariables } from 'twenty-ui/theme-constants';

type EventRowMainObjectUpdatedProps = {
  mainObjectMetadataItem: EnrichedObjectMetadataItem;
  event: TimelineActivity;
};

const StyledEventRowMainObjectUpdatedContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[2]};
  min-width: 0;
  width: 100%;
`;

// Corpo do cartão: uma linha por campo alterado, em pílulas
//   Advogado responsável:  [Vazio] → [TI Precatur]
// (título, hora e autor ficam no cabeçalho do cartão)
export const EventRowMainObjectUpdated = ({
  event,
  mainObjectMetadataItem,
}: EventRowMainObjectUpdatedProps) => {
  const diffEntries = getVisibleTimelineDiffEntries(event.properties?.diff);

  if (diffEntries.length === 0) {
    return null;
  }

  return (
    <StyledEventRowMainObjectUpdatedContainer>
      {diffEntries.map(([diffKey, diffValue]) => (
        <EventFieldDiffContainer
          key={diffKey}
          mainObjectMetadataItem={mainObjectMetadataItem}
          diffKey={diffKey}
          fieldDiff={diffValue}
          eventId={event.id}
        />
      ))}
    </StyledEventRowMainObjectUpdatedContainer>
  );
};
