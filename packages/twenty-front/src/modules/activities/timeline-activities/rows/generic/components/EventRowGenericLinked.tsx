import { t } from '@lingui/core/macro';
import { type KeyboardEvent } from 'react';

import { type EventRowDynamicComponentProps } from '@/activities/timeline-activities/rows/components/EventRowDynamicComponent.types';
import {
  StyledEventRowContent,
  StyledEventRowLinkedRecord,
} from '@/activities/timeline-activities/rows/components/EventRowStyles';
import { useOpenRecordInSidePanel } from '@/side-panel/hooks/useOpenRecordInSidePanel';
import { isNonEmptyString } from '@sniptt/guards';
import { isDefined } from 'twenty-shared/utils';

type EventRowGenericLinkedProps = EventRowDynamicComponentProps;

// Corpo do cartão ("Registro vinculado"): "Precatório: <nome clicável>".
export const EventRowGenericLinked = ({
  event,
  linkedObjectMetadataItem,
}: EventRowGenericLinkedProps) => {
  const { openRecordInSidePanel } = useOpenRecordInSidePanel();

  const objectLabel =
    linkedObjectMetadataItem?.labelSingular ?? t`Linked record`;

  const linkedRecordName = isNonEmptyString(event.linkedRecordCachedName)
    ? event.linkedRecordCachedName
    : t`Untitled`;

  const canOpen =
    isDefined(event.linkedRecordId) &&
    isDefined(linkedObjectMetadataItem?.nameSingular);

  const handleOpen = () => {
    if (!canOpen) {
      return;
    }

    openRecordInSidePanel({
      recordId: event.linkedRecordId as string,
      objectNameSingular: linkedObjectMetadataItem?.nameSingular as string,
    });
  };

  const handleKeyDown = (keyboardEvent: KeyboardEvent<HTMLSpanElement>) => {
    if (keyboardEvent.key === 'Enter' || keyboardEvent.key === ' ') {
      keyboardEvent.preventDefault();
      handleOpen();
    }
  };

  return (
    <StyledEventRowContent>
      <span>{objectLabel}:</span>
      <StyledEventRowLinkedRecord
        role={canOpen ? 'button' : undefined}
        tabIndex={canOpen ? 0 : undefined}
        onClick={handleOpen}
        onKeyDown={handleKeyDown}
      >
        {linkedRecordName}
      </StyledEventRowLinkedRecord>
    </StyledEventRowContent>
  );
};
