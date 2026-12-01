import { styled } from '@linaria/react';

import { EventRow } from '@/activities/timeline-activities/components/EventRow';
import { type EventDayGroup } from '@/activities/timeline-activities/utils/groupEventsByDay';
import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { themeCssVariables } from 'twenty-ui/theme-constants';

type EventsGroupProps = {
  group: EventDayGroup;
  dayLabel: string;
  mainObjectMetadataItem: EnrichedObjectMetadataItem | null;
};

const StyledActivityGroup = styled.div`
  display: flex;
  flex-flow: column;
  gap: ${themeCssVariables.spacing[4]};
  margin-bottom: ${themeCssVariables.spacing[4]};
  width: 100%;
`;

const StyledActivityGroupContainer = styled.div`
  margin-bottom: ${themeCssVariables.spacing[3]};
  margin-top: ${themeCssVariables.spacing[3]};
  position: relative;
`;

const StyledActivityGroupBar = styled.div`
  align-items: center;
  background: ${themeCssVariables.background.secondary};
  border: 1px solid ${themeCssVariables.border.color.light};
  border-radius: ${themeCssVariables.border.radius.md};
  display: flex;
  flex-direction: column;
  height: 100%;
  justify-content: center;
  position: absolute;
  top: 0;
  width: 24px;
`;

// Separador do dia no estilo do Bitrix: linha com o dia numa pílula no meio
const StyledDaySeparator = styled.div`
  align-items: center;
  align-self: stretch;
  display: flex;
  gap: ${themeCssVariables.spacing[3]};
`;

const StyledDaySeparatorLabel = styled.div`
  background: ${themeCssVariables.background.tertiary};
  border-radius: ${themeCssVariables.border.radius.pill};
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.xs};
  font-weight: ${themeCssVariables.font.weight.semiBold};
  padding: ${themeCssVariables.spacing[1]} ${themeCssVariables.spacing[3]};
  white-space: nowrap;
`;

const StyledDaySeparatorLine = styled.div`
  background: ${themeCssVariables.border.color.light};
  border-radius: ${themeCssVariables.border.radius.pill};
  corner-shape: round;
  flex: 1 0 0;
  height: 1px;
`;

export const EventsGroup = ({
  group,
  dayLabel,
  mainObjectMetadataItem,
}: EventsGroupProps) => {
  return (
    <StyledActivityGroup>
      <StyledDaySeparator>
        <StyledDaySeparatorLine />
        <StyledDaySeparatorLabel>{dayLabel}</StyledDaySeparatorLabel>
        <StyledDaySeparatorLine />
      </StyledDaySeparator>
      <StyledActivityGroupContainer>
        <StyledActivityGroupBar />
        {group.items.map((event, index) => (
          <EventRow
            mainObjectMetadataItem={mainObjectMetadataItem}
            key={event.id ?? index}
            event={event}
            isLastEvent={index === group.items.length - 1}
          />
        ))}
      </StyledActivityGroupContainer>
    </StyledActivityGroup>
  );
};
