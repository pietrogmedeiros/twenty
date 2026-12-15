// Etapas cuja regra só vale na ENTRADA: é cobrada quando um registro EXISTENTE
// vai para ela, em qualquer direção, e nunca entra no acúmulo das etapas
// atravessadas. Criar já nela não cobra (o "+" da coluna do Kanban cria o
// registro só com a etapa; os campos vêm depois).
//
// "Viabilidade do ente" (14/12/2026) exige o ente devedor. Ela fica antes do
// Novo Lead na lista, e voltar de etapa é sempre livre: pela regra comum, ir do
// Novo Lead (ou de qualquer etapa adiante) para ela nunca seria cobrado.
export const PRECATUR_STAGE_RULE_ENTRY_ONLY_STAGES: readonly string[] = [
  'VIABILIDADE_ENTE',
];
