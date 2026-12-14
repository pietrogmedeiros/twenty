// Precatur: campos numéricos que guardam um ANO. Aparecem sem separador de
// milhar ("2029", não "2.029"); o Twenty não tem essa opção por campo.
export const PRECATUR_YEAR_FIELD_NAMES: readonly string[] = [
  'anoOrcamentario',
  'previsaoPagamentoAno',
  'anoPagadorEnte',
  // Espelho do "Ano pagador pelo ente" no Resumo da Negociação
  'analiseAnoPagadorEnte',
  'exercicioPagamento',
];
