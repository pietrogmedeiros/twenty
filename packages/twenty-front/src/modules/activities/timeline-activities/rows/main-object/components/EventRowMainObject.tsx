import { type EventRowDynamicComponentProps } from '@/activities/timeline-activities/rows/components/EventRowDynamicComponent.types';
import { EventRowMainObjectUpdated } from '@/activities/timeline-activities/rows/main-object/components/EventRowMainObjectUpdated';
import { styled } from '@linaria/react';
import { themeCssVariables } from 'twenty-ui/theme-constants';

type EventRowMainObjectProps = EventRowDynamicComponentProps;

const StyledRecordName = styled.div`
  color: ${themeCssVariables.font.color.primary};
  min-width: 0;
  overflow-wrap: anywhere;
`;

// Corpo do cartão: criação, exclusão e restauração mostram o nome do registro
// (o título "Registro criado", a hora e o autor ficam no cabeçalho).
export const EventRowMainObject = ({
  labelIdentifierValue,
  event,
  mainObjectMetadataItem,
}: EventRowMainObjectProps) => {
  const [, eventAction] = event.name.split('.');

  switch (eventAction) {
    case 'created':
    case 'deleted':
    case 'restored': {
      return <StyledRecordName>{labelIdentifierValue}</StyledRecordName>;
    }
    case 'updated': {
      return (
        <EventRowMainObjectUpdated
          event={event}
          mainObjectMetadataItem={mainObjectMetadataItem}
        />
      );
    }
    default:
      return null;
  }
};
