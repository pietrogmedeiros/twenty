// Espelha o servidor (precatur-stage-rule-outcome-stages.constant.ts): etapas de
// desfecho (decisão final, não um passo do processo). Não têm "próxima etapa".
export const PRECATUR_STAGE_RULE_OUTCOME_STAGES: readonly string[] = [
  'APROVADO',
  'COM_RESSALVAS',
  'REPROVADO',
  'PERDIDO',
  // Negócio fora da fila (10/12/2026): fica depois do Fechado na lista, mas
  // ir para ele não cobra as regras das etapas do caminho (nem as do Fechado)
  'STAND_BY',
];
