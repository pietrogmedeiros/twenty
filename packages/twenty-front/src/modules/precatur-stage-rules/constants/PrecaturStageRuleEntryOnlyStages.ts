// Espelha o servidor (precatur-stage-rule-entry-only-stages.constant.ts):
// etapas cuja regra só vale ao entrar nelas. Nunca são "a próxima etapa" no
// caminho do card, então não acendem pontos vermelhos.
export const PRECATUR_STAGE_RULE_ENTRY_ONLY_STAGES: readonly string[] = [
  'VIABILIDADE_ENTE',
];
