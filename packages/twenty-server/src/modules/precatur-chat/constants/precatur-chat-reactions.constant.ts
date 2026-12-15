// Reações nas mensagens do chat (por registro e conversa direta). Guardadas
// na própria mensagem, no campo RAW_JSON "reacoes", no formato
// { "👍": [idDoMembro, ...] }. Só o servidor grava (criar-chat.mjs cria o
// campo; a tela usa as mutations togglePrecaturChatReaction e
// togglePrecaturDirectReaction).
export const PRECATUR_CHAT_REACTIONS_FIELD_NAME = 'reacoes';

// Lista fixa: o navegador não escolhe emoji livre (nem texto qualquer como
// chave do JSON)
export const PRECATUR_CHAT_REACTION_EMOJIS: readonly string[] = [
  '👍',
  '❤️',
  '😂',
  '😮',
  '😢',
  '🙏',
];

export type PrecaturChatReactions = Record<string, string[]>;

// Até 60 reações por minuto por pessoa (chat por registro e conversa direta)
export const PRECATUR_CHAT_REACTION_LIMIT = 60;
export const PRECATUR_CHAT_REACTION_WINDOW_IN_MS = 60 * 1000;
