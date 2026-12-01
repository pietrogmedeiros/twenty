export type PrecaturStageRuleLike = {
  stageFieldName: string | null;
  stageValue: string | null;
  requiredFieldNames: unknown;
};

// Itens exigidos em cada etapa de UM campo de etapa, montados como o servidor
// monta (precatur-stage-rule-validator.service.ts): só valem as regras desse
// campo de etapa e, havendo regra duplicada para a mesma etapa, vale a ÚLTIMA.
export const getPrecaturRuleItemsByStage = ({
  rules,
  stageFieldName,
}: {
  rules: PrecaturStageRuleLike[];
  stageFieldName: string;
}): Map<string, string[]> =>
  new Map(
    rules
      .filter((rule) => rule.stageFieldName === stageFieldName)
      .map((rule) => [
        rule.stageValue ?? '',
        Array.isArray(rule.requiredFieldNames)
          ? rule.requiredFieldNames.filter(
              (item): item is string => typeof item === 'string',
            )
          : [],
      ]),
  );
