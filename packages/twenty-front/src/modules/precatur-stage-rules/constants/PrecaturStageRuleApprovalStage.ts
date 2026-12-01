// Etapa de aprovação (desfecho). Depois da última etapa do processo é o passo
// seguinte do card e tem regra própria; o servidor cobra a regra dela ao mover
// para lá (get-precatur-stages-to-validate.util.ts). As demais etapas de
// desfecho (reprovar, perder) não são "próxima etapa".
export const PRECATUR_STAGE_RULE_APPROVAL_STAGE = 'APROVADO';
