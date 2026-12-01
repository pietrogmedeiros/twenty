import { styled } from '@linaria/react';

import { TIMELINE_STAGE_FIELD_NAME } from '@/activities/timeline-activities/constants/TimelineStageFieldName';
import { useTimelineDiffValueFormatOptions } from '@/activities/timeline-activities/hooks/useTimelineDiffValueFormatOptions';
import {
  StyledEventDiffChip,
  StyledEventDiffEmptyChip,
} from '@/activities/timeline-activities/rows/main-object/components/EventDiffChip';
import { EventFieldDiffLabel } from '@/activities/timeline-activities/rows/main-object/components/EventFieldDiffLabel';
import { EventFieldDiffValue } from '@/activities/timeline-activities/rows/main-object/components/EventFieldDiffValue';
import { EventFieldDiffValueEffect } from '@/activities/timeline-activities/rows/main-object/components/EventFieldDiffValueEffect';
import { EventRelationFieldDiffValues } from '@/activities/timeline-activities/rows/main-object/components/EventRelationFieldDiffValues';
import {
  getTimelineDiffValueText,
  isTimelineDiffValueEmpty,
} from '@/activities/timeline-activities/utils/getTimelineDiffValueText';
import { isRelationFieldChangeValue } from '@/activities/timeline-activities/utils/relationFieldChangeValue';
import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';
import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { Trans } from '@lingui/react/macro';
import { FieldMetadataType } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme-constants';

type EventFieldDiffProps = {
  fieldDiff: { before: unknown; after: unknown };
  mainObjectMetadataItem: EnrichedObjectMetadataItem;
  fieldMetadataItem: FieldMetadataItem | undefined;
  diffArtificialRecordStoreId: string;
};

// "Campo: antes → depois". Quebra de linha normal: nunca corta o texto com "...".
const StyledEventFieldDiffContainer = styled.div`
  align-items: baseline;
  display: flex;
  flex-wrap: wrap;
  gap: ${themeCssVariables.spacing[1]};
  max-width: 100%;
  min-width: 0;
  overflow-wrap: anywhere;
  white-space: normal;
`;

const StyledEmptyValue = StyledEventDiffEmptyChip;

const StyledPlainValue = StyledEventDiffChip;

const StyledArrowContainer = styled.span`
  color: ${themeCssVariables.font.color.secondary};
`;

type EventFieldDiffSideProps = {
  side: 'before' | 'after';
  value: unknown;
  fieldMetadataItem: FieldMetadataItem;
  mainObjectMetadataItem: EnrichedObjectMetadataItem;
  diffArtificialRecordStoreId: string;
};

const EventFieldDiffSide = ({
  side,
  value,
  fieldMetadataItem,
  mainObjectMetadataItem,
  diffArtificialRecordStoreId,
}: EventFieldDiffSideProps) => {
  const formatOptions = useTimelineDiffValueFormatOptions();

  if (isTimelineDiffValueEmpty(value, fieldMetadataItem.type)) {
    return (
      <StyledEmptyValue>
        <Trans>Empty</Trans>
      </StyledEmptyValue>
    );
  }

  const plainText = getTimelineDiffValueText({
    fieldMetadataItem,
    value,
    formatOptions,
  });

  if (isDefined(plainText)) {
    return <StyledPlainValue>{plainText}</StyledPlainValue>;
  }

  // Tipos complexos (links, e-mails, anexos...): usa o componente padrão do campo,
  // com um registro "artificial" próprio para cada lado (antes / depois).
  const sideStoreId = `${diffArtificialRecordStoreId}--${side}`;

  return (
    <>
      <EventFieldDiffValueEffect
        diffArtificialRecordStoreId={sideStoreId}
        mainObjectMetadataItem={mainObjectMetadataItem}
        fieldMetadataItem={fieldMetadataItem}
        diffRecord={value as Record<string, unknown>}
      />
      <EventFieldDiffValue
        diffArtificialRecordStoreId={sideStoreId}
        mainObjectMetadataItem={mainObjectMetadataItem}
        fieldMetadataItem={fieldMetadataItem}
      />
    </>
  );
};

export const EventFieldDiff = ({
  fieldDiff,
  mainObjectMetadataItem,
  fieldMetadataItem,
  diffArtificialRecordStoreId,
}: EventFieldDiffProps) => {
  if (!fieldMetadataItem) {
    throw new Error('fieldMetadataItem is required');
  }

  const isStageField = fieldMetadataItem.name === TIMELINE_STAGE_FIELD_NAME;

  const isRelationFieldDiff =
    fieldMetadataItem.type === FieldMetadataType.RELATION &&
    (isRelationFieldChangeValue(fieldDiff.before) ||
      isRelationFieldChangeValue(fieldDiff.after));

  if (isRelationFieldDiff) {
    return (
      <StyledEventFieldDiffContainer>
        <EventFieldDiffLabel fieldMetadataItem={fieldMetadataItem} />
        <EventRelationFieldDiffValues
          fieldDiff={fieldDiff}
          fieldMetadataItem={fieldMetadataItem}
        />
      </StyledEventFieldDiffContainer>
    );
  }

  return (
    <StyledEventFieldDiffContainer>
      {!isStageField && (
        <EventFieldDiffLabel fieldMetadataItem={fieldMetadataItem} />
      )}
      <EventFieldDiffSide
        side="before"
        value={fieldDiff.before}
        fieldMetadataItem={fieldMetadataItem}
        mainObjectMetadataItem={mainObjectMetadataItem}
        diffArtificialRecordStoreId={diffArtificialRecordStoreId}
      />
      <StyledArrowContainer>→</StyledArrowContainer>
      <EventFieldDiffSide
        side="after"
        value={fieldDiff.after}
        fieldMetadataItem={fieldMetadataItem}
        mainObjectMetadataItem={mainObjectMetadataItem}
        diffArtificialRecordStoreId={diffArtificialRecordStoreId}
      />
    </StyledEventFieldDiffContainer>
  );
};
