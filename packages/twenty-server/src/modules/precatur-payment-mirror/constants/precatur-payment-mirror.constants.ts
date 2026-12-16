import { type PrecaturDealSummaryFieldKind } from 'src/modules/precatur-deal-summary/constants/precatur-deal-summary.constants';

// Precatur (16/12/2026): o card do Pagamento ao cedente mostra os dados do
// negócio que o Financeiro precisa para pagar (pedido do Financeiro). Como no
// Resumo da Negociação, são campos próprios do Pagamento ESPELHADOS da
// Negociação ligada (só leitura): quem corrige é o comercial, no negócio, e o
// sistema recopia na mesma hora.
export const PRECATUR_PAYMENT_MIRROR_PAYMENT_OBJECT_NAME = 'pagamento';

export const PRECATUR_PAYMENT_MIRROR_DEAL_OBJECT_NAME = 'negociacao';

// Coluna do Pagamento que aponta para o negócio (muitos para um)
export const PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD = 'negociacaoId';

export const PRECATUR_PAYMENT_MIRROR_PAYMENT_TYPE_FIELD = 'tipo';

// Só o pagamento ao cedente espelha o negócio. O "Recebimento do ente" usa
// Valor e Valor de aquisição para outra coisa e segue digitado.
export const PRECATUR_PAYMENT_MIRROR_ASSIGNOR_TYPE = 'PAGAMENTO_AO_CEDENTE';

export const PRECATUR_PAYMENT_MIRROR_PAYMENT_STATUS_FIELD = 'status';

// Pago ao cedente (Victor, 16/12/2026): os valores viram registro do que foi
// pago e param de acompanhar o negócio; o Financeiro corrige no pagamento.
// Os dados do cedente (texto) continuam espelhando.
export const PRECATUR_PAYMENT_MIRROR_PAID_STATUSES: readonly string[] = [
  'PAGO',
  'CONCILIADO',
];

export type PrecaturPaymentMirrorField = {
  dealField: string;
  paymentField: string;
  kind: Extract<PrecaturDealSummaryFieldKind, 'text' | 'currency'>;
  // Congela quando o pagamento ao cedente é pago (deixa de acompanhar o
  // negócio e volta a ser editável no pagamento)
  frozenWhenPaid?: boolean;
};

// Negociação → Pagamento, na ordem do card pedida pelo Financeiro.
export const PRECATUR_PAYMENT_MIRROR_FIELDS: readonly PrecaturPaymentMirrorField[] =
  [
    { dealField: 'nomeCedente', paymentField: 'cedenteNome', kind: 'text' },
    {
      dealField: 'cpfCnpjCedente',
      paymentField: 'cedenteCpfCnpj',
      kind: 'text',
    },
    { dealField: 'telefone', paymentField: 'cedenteTelefone', kind: 'text' },
    // Dados bancários (16/12/2026): mesma regra do Valor Cedente. Antes ficavam
    // no campo próprio do pagamento, copiados uma vez e travados no negócio
    // desde o Fechado
    {
      dealField: 'dadosBancarios',
      paymentField: 'dadosBancariosCedente',
      kind: 'text',
      frozenWhenPaid: true,
    },
    {
      dealField: 'numeroProcesso',
      paymentField: 'numeroProcesso',
      kind: 'text',
    },
    {
      dealField: 'numeroPrecatorio',
      paymentField: 'numeroPrecatorio',
      kind: 'text',
    },
    { dealField: 'cessionario', paymentField: 'cessionario', kind: 'text' },
    // O próprio negócio já espelha estes dois da Análise Jurídica (Resumo):
    // a mudança na análise chega ao negócio e, dele, ao pagamento
    {
      dealField: 'analisePrevisaoPagamento',
      paymentField: 'previsaoPagamento',
      kind: 'text',
    },
    {
      dealField: 'analiseValorAtualizado',
      paymentField: 'valorAtualizado',
      kind: 'currency',
    },
    // "Valor de aquisição" do Pagamento, rotulado "Valor desembolso"
    {
      dealField: 'valorDesembolso',
      paymentField: 'valorAquisicao',
      kind: 'currency',
      frozenWhenPaid: true,
    },
    // "Valor" do Pagamento, rotulado "Valor cedente"
    {
      dealField: 'valorCedente',
      paymentField: 'valor',
      kind: 'currency',
      frozenWhenPaid: true,
    },
    {
      dealField: 'dividaCedente',
      paymentField: 'dividaCedente',
      kind: 'currency',
    },
  ];

// Campos que congelam no pagamento pago (Valor, Valor de aquisição e dados
// bancários; Victor, 16/12/2026): no negócio ficam travados para as pessoas, e
// a correção feita pelo Financeiro no pagamento volta sozinha para o negócio
// (os relatórios leem o negócio).
export const PRECATUR_PAYMENT_MIRROR_FROZEN_FIELDS: readonly PrecaturPaymentMirrorField[] =
  PRECATUR_PAYMENT_MIRROR_FIELDS.filter(
    ({ frozenWhenPaid }) => frozenWhenPaid === true,
  );

export const PRECATUR_PAYMENT_MIRROR_DEAL_FIELD_NAMES: readonly string[] =
  PRECATUR_PAYMENT_MIRROR_FIELDS.map(({ dealField }) => dealField);
