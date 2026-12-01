import { styled } from '@linaria/react';
import { t } from '@lingui/core/macro';
import { useContext } from 'react';

import { TimelineActivityContext } from '@/activities/timeline-activities/contexts/TimelineActivityContext';

import { useLinkedObjectObjectMetadataItem } from '@/activities/timeline-activities/hooks/useLinkedObjectObjectMetadataItem';
import { EventIconDynamicComponent } from '@/activities/timeline-activities/rows/components/EventIconDynamicComponent';
import { EventRowDynamicComponent } from '@/activities/timeline-activities/rows/components/EventRowDynamicComponent';
import { type TimelineActivity } from '@/activities/timeline-activities/types/TimelineActivity';
import { findFieldMetadataItemByDiffKey } from '@/activities/timeline-activities/utils/findFieldMetadataItemByDiffKey';
import { formatTimelineEventTime } from '@/activities/timeline-activities/utils/formatTimelineEventTime';
import { getTimelineActivityAuthorFullName } from '@/activities/timeline-activities/utils/getTimelineActivityAuthorFullName';
import { getTimelineEventTitle } from '@/activities/timeline-activities/utils/getTimelineEventTitle';
import { getVisibleTimelineDiffEntries } from '@/activities/timeline-activities/utils/getVisibleTimelineDiffEntries';
import { allowRequestsToTwentyIconsState } from '@/client-config/states/allowRequestsToTwentyIcons';
import { currentWorkspaceMemberState } from '@/auth/states/currentWorkspaceMemberState';
import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { getObjectRecordIdentifier } from '@/object-metadata/utils/getObjectRecordIdentifier';
import { recordStoreFamilyState } from '@/object-record/record-store/states/recordStoreFamilyState';
import { useAtomFamilyStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { isDefined } from 'twenty-shared/utils';
import { Avatar } from 'twenty-ui/data-display';
import { themeCssVariables } from 'twenty-ui/theme-constants';
import { dateLocaleState } from '~/localization/states/dateLocaleState';
import { isUndefinedOrNull } from '~/utils/isUndefinedOrNull';

const StyledTimelineItemContainer = styled.div`
  color: ${themeCssVariables.font.color.primary};
  display: flex;
  gap: ${themeCssVariables.spacing[4]};
  justify-content: space-between;
  min-width: 0;
  overflow-wrap: anywhere;
  white-space: normal;
`;

const StyledLeftContainer = styled.div`
  display: flex;
  flex-direction: column;
`;

const StyledIconContainer = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  height: 16px;
  justify-content: center;
  margin: 5px;
  text-decoration-line: underline;
  user-select: none;
  width: 16px;
  z-index: 2;
`;

const StyledVerticalLineContainer = styled.div`
  display: flex;
  flex-shrink: 0;
  height: 100%;
  justify-content: center;
  z-index: 2;
`;

const StyledVerticalLine = styled.div`
  background: ${themeCssVariables.border.color.light};
  height: 100%;
  width: 2px;
`;

// Cartão do evento, no estilo do Bitrix: título + hora e autor no topo,
// a mudança (em pílulas) embaixo.
const StyledCard = styled.div<{ isMarginBottom?: boolean }>`
  background: ${themeCssVariables.background.secondary};
  border: 1px solid ${themeCssVariables.border.color.light};
  border-radius: ${themeCssVariables.border.radius.md};
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[2]};
  margin-bottom: ${({ isMarginBottom }) =>
    isMarginBottom ? themeCssVariables.spacing[3] : '0'};
  min-width: 0;
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
`;

const StyledCardHeader = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[3]};
  justify-content: space-between;
  min-width: 0;
`;

const StyledCardTitleGroup = styled.div`
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: ${themeCssVariables.spacing[2]};
  min-width: 0;
`;

const StyledCardTitle = styled.span`
  color: ${themeCssVariables.font.color.secondary};
  font-weight: ${themeCssVariables.font.weight.semiBold};
`;

const StyledCardTime = styled.span`
  color: ${themeCssVariables.font.color.tertiary};
`;

const StyledAuthor = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  flex-shrink: 0;
  gap: ${themeCssVariables.spacing[1]};
  max-width: 140px;
`;

const StyledAuthorName = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StyledCardBody = styled.div`
  min-width: 0;
`;

type EventRowProps = {
  mainObjectMetadataItem: EnrichedObjectMetadataItem | null;
  isLastEvent?: boolean;
  event: TimelineActivity;
};

export const EventRow = ({
  isLastEvent,
  event,
  mainObjectMetadataItem,
}: EventRowProps) => {
  const currentWorkspaceMember = useAtomStateValue(currentWorkspaceMemberState);

  const allowRequestsToTwentyIcons = useAtomStateValue(
    allowRequestsToTwentyIconsState,
  );

  const { localeCatalog } = useAtomStateValue(dateLocaleState);

  const { recordId } = useContext(TimelineActivityContext);

  const recordStore = useAtomFamilyStateValue(recordStoreFamilyState, recordId);

  const beautifiedCreatedAt = formatTimelineEventTime(
    event.createdAt,
    localeCatalog,
  );
  const linkedObjectMetadataItem = useLinkedObjectObjectMetadataItem(
    event.linkedObjectMetadataId,
  );

  if (isUndefinedOrNull(currentWorkspaceMember)) {
    return null;
  }

  if (isUndefinedOrNull(recordStore)) {
    return null;
  }
  if (isUndefinedOrNull(mainObjectMetadataItem)) {
    return null;
  }

  const labelIdentifier = getObjectRecordIdentifier({
    objectMetadataItem: mainObjectMetadataItem,
    record: recordStore,
    allowRequestsToTwentyIcons,
  });

  const authorFullName = getTimelineActivityAuthorFullName(
    event,
    currentWorkspaceMember,
  );

  const authorMember = event.workspaceMember;
  const authorDisplayName = isDefined(authorMember)
    ? `${authorMember.name?.firstName ?? ''} ${authorMember.name?.lastName ?? ''}`.trim()
    : t`System`;

  const changedFieldNames = getVisibleTimelineDiffEntries(
    event.properties?.diff,
  ).map(
    ([diffKey]) =>
      findFieldMetadataItemByDiffKey(mainObjectMetadataItem.fields, diffKey)
        ?.name ?? diffKey,
  );

  const title = getTimelineEventTitle({
    eventName: event.name,
    linkedObjectNameSingular: linkedObjectMetadataItem?.nameSingular ?? null,
    changedFieldNames,
  });

  return (
    <StyledTimelineItemContainer>
      <StyledLeftContainer>
        <StyledIconContainer>
          <EventIconDynamicComponent
            event={event}
            linkedObjectMetadataItem={linkedObjectMetadataItem}
          />
        </StyledIconContainer>
        {!isLastEvent && (
          <StyledVerticalLineContainer>
            <StyledVerticalLine />
          </StyledVerticalLineContainer>
        )}
      </StyledLeftContainer>
      <StyledCard isMarginBottom={!isLastEvent}>
        <StyledCardHeader>
          <StyledCardTitleGroup>
            <StyledCardTitle>{title}</StyledCardTitle>
            <StyledCardTime>{beautifiedCreatedAt}</StyledCardTime>
          </StyledCardTitleGroup>
          <StyledAuthor>
            <Avatar
              avatarUrl={authorMember?.avatarUrl}
              placeholder={authorDisplayName}
              placeholderColorSeed={authorMember?.id}
              size="sm"
              type="rounded"
            />
            <StyledAuthorName title={authorDisplayName}>
              {authorDisplayName}
            </StyledAuthorName>
          </StyledAuthor>
        </StyledCardHeader>
        <StyledCardBody>
          <EventRowDynamicComponent
            authorFullName={authorFullName}
            labelIdentifierValue={labelIdentifier.name}
            event={event}
            mainObjectMetadataItem={mainObjectMetadataItem}
            linkedObjectMetadataItem={linkedObjectMetadataItem}
          />
        </StyledCardBody>
      </StyledCard>
    </StyledTimelineItemContainer>
  );
};
