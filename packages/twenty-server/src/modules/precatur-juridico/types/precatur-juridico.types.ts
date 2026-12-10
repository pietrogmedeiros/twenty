import { type PrecaturActor } from 'src/modules/precatur-actor/utils/build-precatur-actor.util';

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
  // Usados para completar o pagamento criado pela negociação (o valor pago ao
  // cedente é o "Valor Cedente"; os outros ficam como reserva)
  valorCedente?: PrecaturJuridicoCurrency | null;
  valorAquisicaoReal?: PrecaturJuridicoCurrency | null;
  valorOfertado?: PrecaturJuridicoCurrency | null;
  dadosBancarios?: string | null;
  // Preenchidos pelo sistema quando a análise é reprovada
  motivoPerda?: string | null;
  detalhePerda?: string | null;
  // Tag "Recuperado" (multi-seleção): o sistema acrescenta RECUPERADO quando o
  // negócio sai de Perdido
  recuperado?: string[] | null;
  // Gravados pelas automações em nome de quem as disparou
  updatedBy?: PrecaturActor;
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
  // Obrigatório para reprovar (regra de etapa); vira o motivo da perda do negócio
  motivoReprovacao?: string | null;
  detalheReprovacao?: string | null;
  // Etapa em que estava quando o comercial perdeu o negócio
  etapaAntesPerdaComercial?: string | null;
  // Gravados pelas automações em nome de quem as disparou
  createdBy?: PrecaturActor;
  updatedBy?: PrecaturActor;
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
