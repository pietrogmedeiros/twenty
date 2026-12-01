import { styled } from '@linaria/react';
import { useMemo } from 'react';

import {
  StyledEventDiffChip,
  StyledEventDiffEmptyChip,
} from '@/activities/timeline-activities/rows/main-object/components/EventDiffChip';
import { isRelationFieldChangeValue } from '@/activities/timeline-activities/utils/relationFieldChangeValue';
import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';
import { getObjectRecordIdentifier } from '@/object-metadata/utils/getObjectRecordIdentifier';
import { useFindManyRecords } from '@/object-record/hooks/useFindManyRecords';
import { Trans } from '@lingui/react/macro';
import { isDefined } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme-constants';

type EventRelationFieldDiffValuesProps = {
  fieldDiff: { before: unknown; after: unknown };
  fieldMetadataItem: FieldMetadataItem;
};

// string = nome do registro; null = sem registro ("Vazio"); undefined = carregando.
type RelationDiffDisplayName = string | null | undefined;

const StyledRelationValue = StyledEventDiffChip;

const StyledEmptyValue = StyledEventDiffEmptyChip;

const StyledArrow = styled.span`
  color: ${themeCssVariables.font.color.secondary};
`;

const getRelationRecordId = (value: unknown): string | null => {
  if (!isRelationFieldChangeValue(value)) {
    return null;
  }

  if (!isDefined(value.id) || value.id === '') {
    return null;
  }

  return value.id;
};

const EventRelationFieldDiffValuesWithFetch = ({
  fieldDiff,
  relationTargetObjectMetadataNameSingular,
}: {
  fieldDiff: { before: unknown; after: unknown };
  relationTargetObjectMetadataNameSingular: string;
}) => {
  const relationRecordIds = useMemo(() => {
    const recordIds = new Set<string>();

    for (const relationFieldChangeValue of [
      fieldDiff.before,
      fieldDiff.after,
    ]) {
      const relationRecordId = getRelationRecordId(relationFieldChangeValue);

      if (isDefined(relationRecordId)) {
        recordIds.add(relationRecordId);
      }
    }

    return Array.from(recordIds);
  }, [fieldDiff.after, fieldDiff.before]);

  const { objectMetadataItem: relationTargetObjectMetadataItem } =
    useObjectMetadataItem({
      objectNameSingular: relationTargetObjectMetadataNameSingular,
    });

  const { records, loading } = useFindManyRecords({
    objectNameSingular: relationTargetObjectMetadataNameSingular,
    filter: {
      id: {
        in: relationRecordIds,
      },
    },
    skip: relationRecordIds.length === 0,
  });

  const recordsById = useMemo(
    () => new Map(records.map((record) => [record.id, record])),
    [records],
  );

  const resolveDisplayName = (value: unknown): RelationDiffDisplayName => {
    const relationRecordId = getRelationRecordId(value);

    if (!isDefined(relationRecordId)) {
      return null;
    }

    const relatedRecord = recordsById.get(relationRecordId);

    if (isDefined(relatedRecord)) {
      return getObjectRecordIdentifier({
        objectMetadataItem: relationTargetObjectMetadataItem,
        record: relatedRecord,
        allowRequestsToTwentyIcons: false,
      }).name;
    }

    // Ainda buscando o nome: não é "Vazio" (há um registro), só não chegou.
    if (loading) {
      return undefined;
    }

    return relationRecordId;
  };

  const beforeDisplayName = resolveDisplayName(fieldDiff.before);
  const afterDisplayName = resolveDisplayName(fieldDiff.after);

  return (
    <RelationFieldDiffValue
      beforeDisplayName={beforeDisplayName}
      afterDisplayName={afterDisplayName}
    />
  );
};

const RelationFieldDiffSide = ({
  displayName,
}: {
  displayName: RelationDiffDisplayName;
}) => {
  if (displayName === undefined) {
    return (
      <StyledEmptyValue aria-busy="true" data-testid="relation-diff-loading">
        …
      </StyledEmptyValue>
    );
  }

  return displayName !== null ? (
    <StyledRelationValue>{displayName}</StyledRelationValue>
  ) : (
    <StyledEmptyValue>
      <Trans>Empty</Trans>
    </StyledEmptyValue>
  );
};

// "antes → depois", com quebra de linha normal (sem "..." e sem balão de dica).
const RelationFieldDiffValue = ({
  beforeDisplayName,
  afterDisplayName,
}: {
  beforeDisplayName: RelationDiffDisplayName;
  afterDisplayName: RelationDiffDisplayName;
}) => {
  return (
    <>
      <RelationFieldDiffSide displayName={beforeDisplayName} />
      <StyledArrow>→</StyledArrow>
      <RelationFieldDiffSide displayName={afterDisplayName} />
    </>
  );
};

export const EventRelationFieldDiffValues = ({
  fieldDiff,
  fieldMetadataItem,
}: EventRelationFieldDiffValuesProps) => {
  const relationTargetObjectMetadataNameSingular =
    fieldMetadataItem.relation?.targetObjectMetadata.nameSingular;

  if (!isDefined(relationTargetObjectMetadataNameSingular)) {
    const beforeDisplayName = getRelationRecordId(fieldDiff.before);
    const afterDisplayName = getRelationRecordId(fieldDiff.after);

    return (
      <RelationFieldDiffValue
        beforeDisplayName={beforeDisplayName}
        afterDisplayName={afterDisplayName}
      />
    );
  }

  return (
    <EventRelationFieldDiffValuesWithFetch
      fieldDiff={fieldDiff}
      relationTargetObjectMetadataNameSingular={
        relationTargetObjectMetadataNameSingular
      }
    />
  );
};
