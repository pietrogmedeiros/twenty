// Etapas de desfecho (decisão final, não um passo do processo). Ir para elas
// não exige os campos das etapas puladas: um lead pode ser perdido logo no
// início e o jurídico aprova/reprova na Pré Análise, antes da Due. Sair delas
// para uma etapa do processo (reabrir, ex.: Aprovado → Due depois do aceite)
// exige os campos da etapa de destino, mesmo sendo "voltar" na ordem.
export const PRECATUR_STAGE_RULE_OUTCOME_STAGES: readonly string[] = [
  'APROVADO',
  'COM_RESSALVAS',
  'REPROVADO',
  'PERDIDO',
  // Análise parada porque o comercial perdeu o negócio (09/12/2026): ir para
  // ela não cobra as regras do caminho; na recuperação a análise volta para a
  // etapa salva
  'PERDIDO_COMERCIAL',
  // Negócio fora da fila (10/12/2026): fica depois do Fechado na lista, mas
  // ir para ele não cobra as regras das etapas do caminho (nem as do Fechado)
  'STAND_BY',
];
