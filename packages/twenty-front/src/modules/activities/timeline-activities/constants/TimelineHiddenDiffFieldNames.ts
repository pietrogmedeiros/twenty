// Campos de controle do próprio sistema: não são mudanças de negócio e só
// confundem o Histórico (ex.: "Atualizado por: claude-local → TI Precatur").
// "entrouNaEtapaEm" é o carimbo da data de entrada na etapa: o cartão
// "Etapa alterada" já mostra quando foi.
export const TIMELINE_HIDDEN_DIFF_FIELD_NAMES: readonly string[] = [
  'updatedBy',
  'updatedAt',
  'position',
  'searchVector',
  'entrouNaEtapaEm',
];
