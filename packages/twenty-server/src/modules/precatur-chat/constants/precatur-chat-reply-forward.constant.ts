// Responder e encaminhar (estilo Bitrix). O navegador manda só o id da
// mensagem original; o trecho citado e a origem do encaminhamento são montados
// pelo servidor a partir da original, para ninguém citar um texto que não foi
// escrito nem atribuir uma mensagem a outra pessoa. Campos criados por
// precatur-build/criar-chat.mjs; sem eles, responder/encaminhar fica desligado.
export const PRECATUR_CHAT_REPLY_TO_FIELD_NAME = 'respondeMensagemId';
export const PRECATUR_CHAT_REPLY_SNAPSHOT_FIELD_NAME = 'respondeTrecho';
export const PRECATUR_CHAT_FORWARDED_FROM_ID_FIELD_NAME =
  'encaminhadaDeMensagemId';
export const PRECATUR_CHAT_FORWARDED_FROM_FIELD_NAME = 'encaminhadaDe';

// O trecho citado na resposta é curto: a original continua no histórico
export const PRECATUR_CHAT_REPLY_SNIPPET_MAX_LENGTH = 300;
