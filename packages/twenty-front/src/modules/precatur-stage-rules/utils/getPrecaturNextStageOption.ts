import { PRECATUR_STAGE_RULE_APPROVAL_STAGE } from '@/precatur-stage-rules/constants/PrecaturStageRuleApprovalStage';
import { PRECATUR_STAGE_RULE_ENTRY_ONLY_STAGES } from '@/precatur-stage-rules/constants/PrecaturStageRuleEntryOnlyStages';
import { PRECATUR_STAGE_RULE_OUTCOME_STAGES } from '@/precatur-stage-rules/constants/PrecaturStageRuleOutcomeStages';
import { isDefined } from 'twenty-shared/utils';

export type PrecaturStageOption = {
  value: string;
  label: string;
  position: number;
};

// Etapas do processo que vêm DEPOIS da atual, na ordem das opções, ignorando as
// de desfecho. A primeira é a "próxima etapa"; as demais servem para achar a
// primeira que exige campo quando a próxima não exige nada (ex.: "Direito
// creditório" é um desvio opcional entre a Pré-análise e a Pré-análise
// finalizada). O servidor cobra os campos de todas as etapas puladas.
// Sem etapa atual ou já em etapa de desfecho: lista vazia.
export const getPrecaturFollowingStageOptions = ({
  options,
  currentValue,
}: {
  options: PrecaturStageOption[];
  currentValue: string | null | undefined;
}): PrecaturStageOption[] => {
  if (!isDefined(currentValue) || currentValue === '') {
    return [];
  }

  if (PRECATUR_STAGE_RULE_OUTCOME_STAGES.includes(currentValue)) {
    return [];
  }

  const sortedOptions = [...options].sort(
    (optionA, optionB) => optionA.position - optionB.position,
  );

  const currentOption = sortedOptions.find(
    (option) => option.value === currentValue,
  );

  if (!isDefined(currentOption)) {
    return [];
  }

  // Etapa que só vale na entrada não está no caminho (o servidor não a cobra
  // ao passar por ela)
  return sortedOptions.filter(
    (option) =>
      option.position > currentOption.position &&
      !PRECATUR_STAGE_RULE_OUTCOME_STAGES.includes(option.value) &&
      !PRECATUR_STAGE_RULE_ENTRY_ONLY_STAGES.includes(option.value),
  );
};

// Etapas à frente cuja regra o card ainda vai ter de cumprir, na ordem: as do
// processo depois da atual e, por último, a aprovação (etapa de desfecho que
// também tem regra; o servidor cobra a regra dela ao aprovar). É a MESMA lista
// para os pontos vermelhos do painel e para a lista de documentos.
export const getPrecaturStagesAhead = ({
  options,
  currentValue,
}: {
  options: PrecaturStageOption[];
  currentValue: string | null | undefined;
}): PrecaturStageOption[] => {
  if (
    !isDefined(currentValue) ||
    currentValue === '' ||
    PRECATUR_STAGE_RULE_OUTCOME_STAGES.includes(currentValue)
  ) {
    return [];
  }

  const approvalStage = options.find(
    (option) => option.value === PRECATUR_STAGE_RULE_APPROVAL_STAGE,
  );

  return [
    ...getPrecaturFollowingStageOptions({ options, currentValue }),
    ...(isDefined(approvalStage) ? [approvalStage] : []),
  ];
};
