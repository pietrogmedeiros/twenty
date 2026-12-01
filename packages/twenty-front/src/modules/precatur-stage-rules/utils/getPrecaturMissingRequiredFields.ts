import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';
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

// Campos que AINDA FALTAM para o card avançar até a PRÓXIMA etapa que exige
// algo, segundo as "Regras de etapa" (o mesmo critério que o servidor usa ao
// mudar a etapa; etapas puladas valem juntas; a aprovação entra por último).
// Devolve: nome do campo → rótulo da etapa que exige o campo.
export const getPrecaturMissingRequiredFields = ({
  rules,
  fields,
  record,
}: {
  rules: PrecaturStageRuleLike[];
  fields: PrecaturStageRuleField[];
  record: Record<string, unknown>;
}): Map<string, string> => {
  const missingByFieldName = new Map<string, string>();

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

    // Vale a primeira etapa à frente que ainda tem campo faltando: etapa sem
    // regra (ou já cumprida) não segura o card, então não esconde o que falta
    for (const stage of stagesAhead) {
      const missingInStage = new Map<string, string>();

      for (const requiredName of itemsByStage.get(stage.value) ?? []) {
        if (missingByFieldName.has(requiredName)) {
          continue;
        }

        // Itens "documento:..." não são campos do painel: ficam de fora
        const requiredField = fields.find(
          (field) => field.name === requiredName,
        );

        if (!isDefined(requiredField)) {
          continue;
        }

        const isManyToOneRelation =
          requiredField.type === FieldMetadataType.RELATION &&
          requiredField.relation?.type === RelationType.MANY_TO_ONE;

        const value = isManyToOneRelation
          ? (record[`${requiredName}Id`] ?? record[requiredName])
          : record[requiredName];

        if (!isPrecaturStageRuleFieldFilled(requiredField.type, value)) {
          missingInStage.set(requiredName, stage.label);
        }
      }

      if (missingInStage.size > 0) {
        for (const [name, label] of missingInStage) {
          missingByFieldName.set(name, label);
        }
        break;
      }
    }
  }

  return missingByFieldName;
};
