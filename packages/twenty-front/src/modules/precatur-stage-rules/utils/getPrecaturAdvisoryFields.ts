import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';
import { PRECATUR_STAGE_RULE_ADVISORY_ITEM_PREFIX } from '@/precatur-stage-rules/constants/PrecaturStageRuleAdvisoryItemPrefix';
import { getPrecaturStagesAhead } from '@/precatur-stage-rules/utils/getPrecaturNextStageOption';
import {
  getPrecaturRuleItemsByStage,
  type PrecaturStageRuleLike,
} from '@/precatur-stage-rules/utils/getPrecaturRuleItemsByStage';
import { isPrecaturStageRuleFieldFilled } from '@/precatur-stage-rules/utils/isPrecaturStageRuleFieldFilled';
import { FieldMetadataType, RelationType } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

type PrecaturStageRuleField = Pick<
  FieldMetadataItem,
  'name' | 'type' | 'options' | 'relation'
>;

// Campos vazios citados como "aviso:<campo>" na regra de QUALQUER etapa à
// frente (não só a próxima): sinalizam o que convém preencher sem travar nada.
// Devolve: nome do campo → rótulo da primeira etapa à frente que cita o aviso.
export const getPrecaturAdvisoryFields = ({
  rules,
  fields,
  record,
}: {
  rules: PrecaturStageRuleLike[];
  fields: PrecaturStageRuleField[];
  record: Record<string, unknown>;
}): Map<string, string> => {
  const advisoryByFieldName = new Map<string, string>();

  const stageFieldNames = new Set(
    rules
      .map((rule) => rule.stageFieldName)
      .filter((name): name is string => isDefined(name)),
  );

  for (const stageFieldName of stageFieldNames) {
    const stageField = fields.find(
      (field) =>
        field.name === stageFieldName &&
        field.type === FieldMetadataType.SELECT,
    );

    if (!isDefined(stageField)) {
      continue;
    }

    const itemsByStage = getPrecaturRuleItemsByStage({
      rules,
      stageFieldName,
    });

    const stagesAhead = getPrecaturStagesAhead({
      options: (stageField.options ?? []).map((option) => ({
        value: option.value,
        label: option.label,
        position: option.position,
      })),
      currentValue: record[stageFieldName] as string | null | undefined,
    });

    for (const stage of stagesAhead) {
      for (const item of itemsByStage.get(stage.value) ?? []) {
        if (!item.startsWith(PRECATUR_STAGE_RULE_ADVISORY_ITEM_PREFIX)) {
          continue;
        }

        const fieldName = item.slice(
          PRECATUR_STAGE_RULE_ADVISORY_ITEM_PREFIX.length,
        );

        if (advisoryByFieldName.has(fieldName)) {
          continue;
        }

        const field = fields.find((candidate) => candidate.name === fieldName);

        if (!isDefined(field)) {
          continue;
        }

        const isManyToOneRelation =
          field.type === FieldMetadataType.RELATION &&
          field.relation?.type === RelationType.MANY_TO_ONE;

        const value = isManyToOneRelation
          ? (record[`${fieldName}Id`] ?? record[fieldName])
          : record[fieldName];

        if (!isPrecaturStageRuleFieldFilled(field.type, value)) {
          advisoryByFieldName.set(fieldName, stage.label);
        }
      }
    }
  }

  return advisoryByFieldName;
};
