export type PrecaturJuridicoCurrency = {
  amountMicros: number | string | null;
  currencyCode: string | null;
};

export type PrecaturJuridicoDeal = {
  id: string;
  name: string | null;
  status: string | null;
  precatorioId: string | null;
  decisaoJuridica: string | null;
  responsavelComercialId?: string | null;
  aceite?: boolean | null;
  // Espelho do Advogado responsável da análise (preenchido pelo sistema)
  advogadoJuridicoId?: string | null;
  // Usados para completar o pagamento criado pela negociação
  valorAquisicaoReal?: PrecaturJuridicoCurrency | null;
  valorOfertado?: PrecaturJuridicoCurrency | null;
  dadosBancarios?: string | null;
};

export type PrecaturJuridicoAnalysis = {
  id: string;
  name: string | null;
  status: string | null;
  precatorioId: string | null;
  negociacaoId: string | null;
  createdAt: string;
  advogadoResponsavelId?: string | null;
  // Resultado da pré-análise (preenchidos para finalizá-la)
  calculoAtualizadoValor?: {
    amountMicros: number | string | null;
    currencyCode: string | null;
  } | null;
  desagioAplicado?: number | null;
};

export type PrecaturJuridicoPayment = {
  id: string;
  name: string | null;
  tipo: string | null;
  status: string | null;
  precatorioId: string | null;
  negociacaoId?: string | null;
  valor?: PrecaturJuridicoCurrency | null;
  dadosBancariosCedente?: string | null;
};

export type PrecaturJuridicoPostPurchase = {
  id: string;
  name: string | null;
  etapa: string | null;
  pagamentoId: string | null;
  precatorioId: string | null;
  negociacaoId: string | null;
  responsavelJuridicoId: string | null;
};
