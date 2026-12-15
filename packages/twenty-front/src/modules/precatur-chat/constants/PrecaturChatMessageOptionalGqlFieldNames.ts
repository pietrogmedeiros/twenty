// Campos que nem todo workspace tem (criados pelo criar-chat.mjs depois da
// primeira versão). Só entram na consulta quando existem: pedir um campo que
// não existe derruba a consulta inteira e o chat não carrega.
export const PRECATUR_CHAT_MESSAGE_OPTIONAL_GQL_FIELD_NAMES = [
  'versoesAnteriores',
  'respondeMensagemId',
  'respondeTrecho',
  'encaminhadaDeMensagemId',
  'encaminhadaDe',
  'reacoes',
] as const;
