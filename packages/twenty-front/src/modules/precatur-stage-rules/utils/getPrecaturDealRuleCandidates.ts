import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { type PrecaturStageRuleCandidate } from '@/precatur-stage-rules/types/PrecaturStageRuleCandidate';
import { getPrecaturStageRuleCandidateFields } from '@/precatur-stage-rules/utils/getPrecaturStageRuleCandidateFields';
import { isDefined } from 'twenty-shared/utils';
import { FieldMetadataType, RelationType } from '~/generated-metadata/graphql';

// Item de regra que exige um campo da Negociação ligada ao registro (o
// servidor confere em precatur-stage-rule-validator: "negociacao:<campo>")
export const PRECATUR_STAGE_RULE_DEAL_ITEM_PREFIX = 'negociacao:';

const DEAL_OBJECT_NAME = 'negociacao';

// Campos da Negociação que a etapa de um objeto ligado a ela pode exigir
// (ex.: a Due da Análise Jurídica exige o "Aceite" marcado no negócio)
export const getPrecaturDealRuleCandidates = (
  objectMetadataItems: EnrichedObjectMetadataItem[],
  selectedObject: EnrichedObjectMetadataItem | undefined,
): PrecaturStageRuleCandidate[] => {
  if (
    !isDefined(selectedObject) ||
    selectedObject.nameSingular === DEAL_OBJECT_NAME ||
    // O servidor acha o negócio pelo vínculo "negociacao" (muitos para um)
    !selectedObject.fields.some(
      (field) =>
        field.name === DEAL_OBJECT_NAME &&
        field.isActive === true &&
        field.type === FieldMetadataType.RELATION &&
        field.relation?.type === RelationType.MANY_TO_ONE,
    )
  ) {
    return [];
  }

  const dealObject = objectMetadataItems.find(
    (item) => item.nameSingular === DEAL_OBJECT_NAME,
  );

  if (!isDefined(dealObject)) {
    return [];
  }

  return getPrecaturStageRuleCandidateFields(dealObject.fields, 'status').map(
    (field) => ({
      id: `${PRECATUR_STAGE_RULE_DEAL_ITEM_PREFIX}${field.name}`,
      name: `${PRECATUR_STAGE_RULE_DEAL_ITEM_PREFIX}${field.name}`,
      label: `Negócio: ${field.label}`,
    }),
  );
};
