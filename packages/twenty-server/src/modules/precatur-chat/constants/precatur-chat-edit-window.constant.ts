// O autor pode editar a própria mensagem até 15 min depois de enviar.
// A folga cobre relógio do navegador adiantado e latência do envio.
export const PRECATUR_CHAT_EDIT_WINDOW_IN_MS = 15 * 60 * 1000;
export const PRECATUR_CHAT_EDIT_WINDOW_GRACE_IN_MS = 60 * 1000;

// Campos que nem o autor muda: a mensagem não troca de registro nem de anexos
export const PRECATUR_CHAT_LOCKED_FIELD_NAMES = [
  'id',
  'targetObjectNameSingular',
  'targetRecordId',
  'targetRecordLabel',
  'attachmentIds',
  'createdAt',
  'createdBy',
  'deletedAt',
];

// Campos que o servidor preenche sozinho na criação: o que vier do navegador
// é descartado (senão daria para antedatar). O autor é regravado à parte.
export const PRECATUR_CHAT_CLIENT_STRIPPED_FIELD_NAMES = [
  'createdAt',
  'editedAt',
  'deletedAt',
];
