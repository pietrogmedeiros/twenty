// Precatur (14/12/2026): campos de MÃO DUPLA entre a Negociação e a Análise
// Jurídica. O mesmo dado existe nos dois cards, cada área edita no card que já
// usa (o perfil Comercial não edita a análise e o Jurídico não edita o
// negócio) e o sistema copia para o outro lado. Vale sempre a análise MAIS
// RECENTE do negócio (mesmo critério do Resumo da Negociação).
//
// Diferente do Resumo (precatur-deal-summary), que só copia da análise para o
// negócio e trava o campo do negócio para pessoas.
export const PRECATUR_SHARED_FIELDS_DEAL_OBJECT_NAME = 'negociacao';

export const PRECATUR_SHARED_FIELDS_ANALYSIS_OBJECT_NAME = 'analiseJuridica';

// Campo da análise que aponta para o negócio (muitos para um)
export const PRECATUR_SHARED_FIELDS_ANALYSIS_DEAL_FIELD = 'negociacaoId';

export type PrecaturSharedFieldKind = 'multiSelect' | 'currency';

export type PrecaturSharedFieldPair = {
  dealField: string;
  analysisField: string;
  kind: PrecaturSharedFieldKind;
};

export const PRECATUR_SHARED_FIELD_PAIRS: readonly PrecaturSharedFieldPair[] = [
  // Esfera: o advogado preenche na análise para finalizar a pré-análise sem
  // depender do closer; o closer continua vendo/preenchendo no negócio
  { dealField: 'tags', analysisField: 'esfera', kind: 'multiSelect' },
  // Honorários contratuais (R$): o jurídico edita na análise, o comercial no
  // negócio
  {
    dealField: 'analiseHonorariosValor',
    analysisField: 'honorariosContratuaisValor',
    kind: 'currency',
  },
];
