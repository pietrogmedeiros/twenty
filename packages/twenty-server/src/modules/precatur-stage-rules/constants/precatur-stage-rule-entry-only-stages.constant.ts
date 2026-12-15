// Etapas cuja regra só vale na ENTRADA: é cobrada quando o registro vai para
// ela (em qualquer direção, inclusive nascendo nela) e nunca entra no acúmulo
// das etapas atravessadas.
//
// "Viabilidade do ente" (14/12/2026) exige o ente devedor. Ela fica na frente
// do Novo Lead na lista, então pela regra comum: voltar do Novo Lead para ela
// nunca seria cobrado, e um negócio criado já adiante (integrações criam direto
// no Jurídico) seria cobrado por ela.
export const PRECATUR_STAGE_RULE_ENTRY_ONLY_STAGES: readonly string[] = [
  'VIABILIDADE_ENTE',
];
