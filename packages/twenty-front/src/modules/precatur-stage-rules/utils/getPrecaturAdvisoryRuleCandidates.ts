import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';
import { PRECATUR_STAGE_RULE_ADVISORY_ITEM_PREFIX } from '@/precatur-stage-rules/constants/PrecaturStageRuleAdvisoryItemPrefix';
import { type PrecaturStageRuleCandidate } from '@/precatur-stage-rules/types/PrecaturStageRuleCandidate';
import { getPrecaturStageRuleCandidateFields } from '@/precatur-stage-rules/utils/getPrecaturStageRuleCandidateFields';

// Os mesmos campos do objeto, como AVISO: ponto âmbar no painel, sem travar
export const getPrecaturAdvisoryRuleCandidates = (
  fields: FieldMetadataItem[],
  stageFieldName: string,
): PrecaturStageRuleCandidate[] =>
  getPrecaturStageRuleCandidateFields(fields, stageFieldName).map((field) => ({
    id: `${PRECATUR_STAGE_RULE_ADVISORY_ITEM_PREFIX}${field.name}`,
    name: `${PRECATUR_STAGE_RULE_ADVISORY_ITEM_PREFIX}${field.name}`,
    label: `Aviso (não trava): ${field.label}`,
  }));

export const isPrecaturAdvisoryRuleItem = (item: string) =>
  item.startsWith(PRECATUR_STAGE_RULE_ADVISORY_ITEM_PREFIX);
