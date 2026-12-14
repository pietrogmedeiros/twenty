// Precatur: conversa direta entre duas pessoas (estilo Bitrix). Objetos
// criados por precatur-build/criar-chat.mjs, sem acesso para nenhum perfil:
// tudo passa pelas consultas de PrecaturDirectChatResolver.
export const PRECATUR_DIRECT_CONVERSATION_OBJECT_NAME = 'conversaDireta';
export const PRECATUR_DIRECT_MESSAGE_OBJECT_NAME = 'mensagemDireta';

// Id da conversa = uuid v5 do par (o mesmo par sempre cai na mesma conversa,
// mesmo com as duas pessoas escrevendo a primeira mensagem ao mesmo tempo)
export const PRECATUR_DIRECT_CONVERSATION_NAMESPACE =
  '6f2c1a8e-3d4b-4c5e-9f7a-1b2c3d4e5f60';

export const PRECATUR_DIRECT_MESSAGE_MAX_LENGTH = 4000;
export const PRECATUR_DIRECT_MESSAGES_LIMIT = 100;
export const PRECATUR_DIRECT_CONVERSATIONS_LIMIT = 100;
export const PRECATUR_DIRECT_PREVIEW_MAX_LENGTH = 160;
export const PRECATUR_DIRECT_NAME_MAX_LENGTH = 80;
