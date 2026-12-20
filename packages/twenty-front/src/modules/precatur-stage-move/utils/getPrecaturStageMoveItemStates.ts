import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';
import { type PrecaturStageMoveMissingItem } from '@/precatur-stage-move/types/PrecaturStageMoveCheck';
import { isPrecaturStageRuleFieldFilled } from '@/precatur-stage-rules/utils/isPrecaturStageRuleFieldFilled';
import { FieldMetadataType, RelationType } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

type PrecaturStageMoveField = Pick<
  FieldMetadataItem,
  'name' | 'type' | 'relation'
>;

export type PrecaturStageMoveItemState = {
  item: PrecaturStageMoveMissingItem;
  isDone: boolean;
};

const getFieldValue = (
  field: PrecaturStageMoveField,
  record: Record<string, unknown> | null | undefined,
) => {
  const isManyToOneRelation =
    field.type === FieldMetadataType.RELATION &&
    field.relation?.type === RelationType.MANY_TO_ONE;

  return isManyToOneRelation
    ? (record?.[`${field.name}Id`] ??
        (record?.[field.name] as { id?: unknown } | null | undefined)?.id)
    : record?.[field.name];
};

// Cada item do pop-up: campo (do registro ou do negócio) fica cumprido quando
// o rascunho o preenche, com o mesmo critério do servidor; documento, quando a
// última conferência do servidor já não o cobra (o envio é na hora).
export const getPrecaturStageMoveItemStates = ({
  items,
  recordFields,
  dealFields,
  draftRecord,
  draftDeal,
  missingDocumentTypes,
}: {
  items: PrecaturStageMoveMissingItem[];
  recordFields: PrecaturStageMoveField[];
  dealFields: PrecaturStageMoveField[];
  draftRecord: Record<string, unknown> | null | undefined;
  draftDeal: Record<string, unknown> | null | undefined;
  missingDocumentTypes: ReadonlySet<string>;
}): PrecaturStageMoveItemState[] =>
  items.map((item) => {
    if (item.kind === 'document') {
      return { item, isDone: !missingDocumentTypes.has(item.name) };
    }

    const isDealItem = item.kind === 'dealField';
    const field = (isDealItem ? dealFields : recordFields).find(
      (candidate) => candidate.name === item.name,
    );

    if (!isDefined(field)) {
      return { item, isDone: false };
    }

    return {
      item,
      isDone: isPrecaturStageRuleFieldFilled(
        field.type,
        getFieldValue(field, isDealItem ? draftDeal : draftRecord),
      ),
    };
  });
