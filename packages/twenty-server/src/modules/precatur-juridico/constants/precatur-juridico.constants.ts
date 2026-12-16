// Funil comercial: ao entrar na etapa "Jurídico" o negócio é espelhado para
// a Análise Jurídica. Duas travas (nov/2026):
//  1. sair do Jurídico para a proposta exige a pré-análise finalizada (ou uma
//     decisão final);
//  2. ir para "Fechado" exige a análise aprovada (Due e Análise definitiva
//     acontecem depois que a proposta é aceita).
export const PRECATUR_JURIDICO_DEAL_OBJECT_NAME = 'negociacao';
export const PRECATUR_JURIDICO_DEAL_STAGE_FIELD_NAME = 'status';
// Valor herdado da opção "- {{Jurídico}} no pipeline." (só o rótulo foi
// trocado, para não quebrar as regras de etapa já gravadas com ele)
export const PRECATUR_JURIDICO_DEAL_STAGE_VALUE = 'JURIDICO_NO_PIPELINE';
export const PRECATUR_JURIDICO_DEAL_REJECTED_STAGE_VALUE = 'PERDIDO';
export const PRECATUR_JURIDICO_DEAL_CLOSED_STAGE_VALUE = 'FECHADO';
// Etapa do negócio entre "Jurídico" e "Proposta Enviada" (13/12/2026, como
// no Bitrix): o negócio vai sozinho para ela quando a pré-análise é
// finalizada, no mesmo momento do aviso ao closer. Workspace sem a opção
// (ex.: Filial Salvador) só não move.
export const PRECATUR_JURIDICO_DEAL_PRE_ANALYSIS_DONE_STAGE_VALUE =
  'PRE_ANALISE_FINALIZADA';
// "Stand by" fica fora da fila, como o Perdido: está depois do Fechado na
// lista de etapas, mas ir para ele não é "passar do Fechado" (10/12/2026)
export const PRECATUR_JURIDICO_DEAL_STAND_BY_STAGE_VALUE = 'STAND_BY';

export const PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME = 'analiseJuridica';

export const PRECATUR_JURIDICO_ANALYSIS_STATUS = {
  PENDING: 'PRE_ANALISE_AUTOMATICA',
  // Crédito ainda sem precatório: a pré-análise espera ele virar precatório
  CREDIT_RIGHT: 'DIREITO_CREDITORIO',
  // Pré-análise concluída: devolve o negócio ao comercial, com valor
  // atualizado e deságio, para o closer fazer a proposta
  PRE_ANALYSIS_DONE: 'PRE_ANALISE_FINALIZADA',
  // Proposta aceita: o jurídico começa a Due
  DUE: 'DUE',
  FINAL_ANALYSIS: 'ANALISE_DEFINITIVA',
  // Depois da análise definitiva, antes da decisão final (07/12/2026)
  DOCUMENTATION: 'DOCUMENTACAO',
  APPROVED: 'APROVADO',
  APPROVED_WITH_CAVEATS: 'COM_RESSALVAS',
  REJECTED: 'REPROVADO',
  // O comercial perdeu o negócio (09/12/2026): a análise sai de qualquer etapa
  // e guarda em qual estava (etapaAntesPerdaComercial) para voltar a ela se o
  // negócio for recuperado. Não é decisão do jurídico: o negócio mantém a
  // decisão que tinha (Aprovado continua Aprovado).
  COMMERCIAL_LOSS: 'PERDIDO_COMERCIAL',
} as const;

// Decisões finais: não são herdadas por outra negociação do mesmo precatório
export const PRECATUR_JURIDICO_ANALYSIS_FINAL_STATUSES: readonly string[] = [
  PRECATUR_JURIDICO_ANALYSIS_STATUS.APPROVED,
  PRECATUR_JURIDICO_ANALYSIS_STATUS.APPROVED_WITH_CAVEATS,
  PRECATUR_JURIDICO_ANALYSIS_STATUS.REJECTED,
];

// O comercial marca "Aceite" na negociação quando o cedente aceita a proposta.
// Marcar é livre (10/12/2026); a Due começa sozinha quando a pré-análise está
// finalizada, o aceite marcado e os documentos da regra da Due anexados
// (PrecaturJuridicoDueTriggerService), seja qual for o último a acontecer.
export const PRECATUR_JURIDICO_DEAL_ACCEPTANCE_FIELD_NAME = 'aceite';
// Dados bancários: até 16/12/2026 travavam no negócio quando o pagamento ao
// cedente nascia. Agora seguem a regra do Valor Cedente (módulo
// precatur-payment-mirror): espelhados no pagamento até ele ser pago; depois
// de pago, travam no negócio e o Financeiro corrige no pagamento (volta ao
// negócio).
export const PRECATUR_JURIDICO_ANALYSIS_STAGE_FIELD_NAME = 'status';

// Campos criados por precatur-build/criar-espelho-juridico.mjs
export const PRECATUR_JURIDICO_DEAL_DECISION_FIELD_NAME = 'decisaoJuridica';
export const PRECATUR_JURIDICO_ANALYSIS_DEAL_FIELD_NAME = 'negociacao';

// Perdido no comercial / recuperação (09/12/2026). Campos e opções criados por
// precatur-build/jornada-lead-local/twenty_local_perdido_comercial.py
export const PRECATUR_JURIDICO_ANALYSIS_STAGE_BEFORE_LOSS_FIELD_NAME =
  'etapaAntesPerdaComercial';
// Negócio que saiu de "Perdido" ganha esta marca na tag "Recuperado" (campo
// próprio desde 10/12/2026; antes ia na Esfera). Aparece no card do Kanban.
export const PRECATUR_JURIDICO_DEAL_RECOVERED_FIELD_NAME = 'recuperado';
export const PRECATUR_JURIDICO_DEAL_RECOVERED_TAG = 'RECUPERADO';
// Rótulos das etapas da análise, para os avisos no bate-papo do negócio
export const PRECATUR_JURIDICO_ANALYSIS_STATUS_LABELS: Readonly<
  Record<string, string>
> = {
  PRE_ANALISE_AUTOMATICA: 'Pré-análise',
  DIREITO_CREDITORIO: 'Direito creditório',
  PRE_ANALISE_FINALIZADA: 'Pré-análise finalizada',
  DUE: 'Due',
  ANALISE_DEFINITIVA: 'Análise definitiva',
  DOCUMENTACAO: 'Documentação',
  APROVADO: 'Aprovado',
  COM_RESSALVAS: 'Com ressalvas',
  REPROVADO: 'Reprovado',
  PERDIDO_COMERCIAL: 'Perdido no comercial',
};

// O card do negócio mostra em que etapa a análise está enquanto não há
// decisão final. "AGUARDANDO" é o valor antigo, hoje rotulado "Aguardando
// pré-análise" (os negócios já gravados com ele continuam certos).
export const PRECATUR_JURIDICO_DECISION = {
  WAITING: 'AGUARDANDO',
  PRE_ANALYSIS_DONE: 'PRE_ANALISE_FINALIZADA',
  WAITING_DUE: 'AGUARDANDO_DUE',
  WAITING_FINAL_ANALYSIS: 'AGUARDANDO_ANALISE_DEFINITIVA',
  WAITING_DOCUMENTATION: 'AGUARDANDO_DOCUMENTACAO',
  APPROVED: 'APROVADO',
  APPROVED_WITH_CAVEATS: 'COM_RESSALVAS',
  REJECTED: 'REPROVADO',
} as const;

// Reprovação (09/12/2026): a advogada informa o motivo NA ANÁLISE (a regra
// de etapa do "Reprovado" exige o campo motivoReprovacao) e o negócio vai para
// Perdido já com o Motivo da perda "Análise jurídica recusada" e, no Detalhe,
// quem reprovou + motivo + detalhe. Campos criados por
// precatur-build/jornada-lead-local/twenty_local_motivo_reprovacao.py
export const PRECATUR_JURIDICO_DEAL_LOSS_REASON_REJECTED = 'ANALISE_RECUSADA';
// Mesmas opções do script (valor → rótulo; o Twenty recusa vírgula no rótulo)
export const PRECATUR_JURIDICO_REJECTION_REASON_LABELS: Readonly<
  Record<string, string>
> = {
  BLOQUEIO_PENHORA: 'Bloqueio / penhora do crédito',
  CESSAO_ANTERIOR: 'Crédito já cedido a terceiro',
  JA_PAGO: 'Crédito já pago',
  TITULARIDADE: 'Crédito não é do cliente (titularidade)',
  SEM_PRECATORIO: 'Sem precatório expedido',
  VALOR_BAIXO: 'Valor líquido baixo',
  DOCUMENTACAO_INSUFICIENTE: 'Documentação insuficiente nos autos',
  RISCO_PROCESSUAL: 'Risco processual (recurso / rescisória / nulidade)',
  OUTRO: 'Outro (explicar no detalhe)',
};

export type PrecaturJuridicoDecision =
  (typeof PRECATUR_JURIDICO_DECISION)[keyof typeof PRECATUR_JURIDICO_DECISION];

// Pagamento ao cedente pago abre o Acompanhamento Pós-Compra (o trabalho
// jurídico segue até a Precatur receber ou ceder o crédito adiante).
export const PRECATUR_JURIDICO_PAYMENT_OBJECT_NAME = 'pagamento';
export const PRECATUR_JURIDICO_PAYMENT_TO_ASSIGNOR_TYPE =
  'PAGAMENTO_AO_CEDENTE';
export const PRECATUR_JURIDICO_PAYMENT_PAID_STATUSES = ['PAGO', 'CONCILIADO'];
// Pagamento criado pela negociação começa como previsto
export const PRECATUR_JURIDICO_PAYMENT_DEFAULT_STATUS = 'PREVISTO';

export const PRECATUR_JURIDICO_POST_PURCHASE_OBJECT_NAME =
  'acompanhamentoPosCompra';
export const PRECATUR_JURIDICO_POST_PURCHASE_FIRST_STAGE = 'PETICIONAR_CESSAO';
