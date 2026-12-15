// Precatur: "Resumo" da Negociação. Campos da Análise Jurídica que o closer
// precisa ver sem sair do negócio ficam ESPELHADOS em campos próprios da
// Negociação (só leitura). A fonte continua sendo a análise: quem corrige é o
// jurídico, na análise, e o sistema recopia.
export const PRECATUR_DEAL_SUMMARY_DEAL_OBJECT_NAME = 'negociacao';

export const PRECATUR_DEAL_SUMMARY_ANALYSIS_OBJECT_NAME = 'analiseJuridica';

// Campo da análise que aponta para o negócio (muitos para um)
export const PRECATUR_DEAL_SUMMARY_ANALYSIS_DEAL_FIELD = 'negociacaoId';

export type PrecaturDealSummaryFieldKind =
  | 'text'
  | 'number'
  | 'currency'
  | 'richText'
  | 'multiSelect';

export type PrecaturDealSummaryMirrorField = {
  analysisField: string;
  dealField: string;
  kind: PrecaturDealSummaryFieldKind;
};

// Análise → Negociação. Os nomes na Negociação começam com "analise" para
// deixar claro, nas regras de etapa e nos filtros, que o dado vem da análise.
export const PRECATUR_DEAL_SUMMARY_MIRROR_FIELDS: readonly PrecaturDealSummaryMirrorField[] =
  [
    {
      analysisField: 'anoOrcamentario',
      dealField: 'analiseAnoOrcamentario',
      kind: 'text',
    },
    {
      analysisField: 'previsaoPagamentoAno',
      dealField: 'analisePrevisaoPagamento',
      kind: 'text',
    },
    {
      analysisField: 'anoPagadorEnte',
      dealField: 'analiseAnoPagadorEnte',
      kind: 'number',
    },
    {
      analysisField: 'calculoAtualizadoValor',
      dealField: 'analiseValorAtualizado',
      kind: 'currency',
    },
    {
      analysisField: 'honorariosContratuaisPercentual',
      dealField: 'analiseHonorariosPercentual',
      kind: 'number',
    },
    {
      analysisField: 'pendenciasProvidenciar',
      dealField: 'analisePendencias',
      kind: 'richText',
    },
    // Tag que o jurídico marca quando falta algo do comercial: aparece no
    // card do Kanban do comercial; quem tira é o advogado, na análise
    {
      analysisField: 'pendenciaComercial',
      dealField: 'analisePendenciaComercial',
      kind: 'multiSelect',
    },
  ];

export const PRECATUR_DEAL_SUMMARY_DEAL_FIELD_NAMES: readonly string[] =
  PRECATUR_DEAL_SUMMARY_MIRROR_FIELDS.map(({ dealField }) => dealField);

export const PRECATUR_DEAL_SUMMARY_ANALYSIS_FIELD_NAMES: readonly string[] =
  PRECATUR_DEAL_SUMMARY_MIRROR_FIELDS.map(({ analysisField }) => analysisField);
