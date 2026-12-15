// O autor pode editar a própria mensagem até 15 min depois de enviar.
// A folga cobre relógio do navegador adiantado e latência do envio.
export const PRECATUR_CHAT_EDIT_WINDOW_IN_MS = 15 * 60 * 1000;
export const PRECATUR_CHAT_EDIT_WINDOW_GRACE_IN_MS = 60 * 1000;

// Campos que nem o autor muda: a mensagem não troca de registro nem de anexos,
// e a resposta/encaminhamento fica preso à mensagem original
export const PRECATUR_CHAT_LOCKED_FIELD_NAMES = [
  'id',
  'targetObjectNameSingular',
  'targetRecordId',
  'targetRecordLabel',
  'attachmentIds',
  'createdAt',
  'createdBy',
  'deletedAt',
  'versoesAnteriores',
  'respondeMensagemId',
  'respondeTrecho',
  'encaminhadaDeMensagemId',
  'encaminhadaDe',
  // Reações: só pela mutation togglePrecaturChatReaction
  'reacoes',
];

// Texto anterior de cada edição, guardado na própria mensagem: quem pode ver a
// mensagem vê as versões ("editada" abre o original). Só o servidor grava.
export const PRECATUR_CHAT_PREVIOUS_VERSIONS_FIELD_NAME = 'versoesAnteriores';

// Campos que o servidor preenche sozinho na criação: o que vier do navegador
// é descartado (senão daria para antedatar). O autor é regravado à parte, e o
// trecho citado/origem do encaminhamento vêm da mensagem original.
export const PRECATUR_CHAT_CLIENT_STRIPPED_FIELD_NAMES = [
  'createdAt',
  'editedAt',
  'deletedAt',
  'versoesAnteriores',
  'respondeTrecho',
  'encaminhadaDe',
  'reacoes',
];
