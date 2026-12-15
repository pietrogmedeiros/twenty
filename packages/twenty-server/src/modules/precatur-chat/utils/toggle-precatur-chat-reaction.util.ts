import {
  PRECATUR_CHAT_REACTION_EMOJIS,
  type PrecaturChatReactions,
} from 'src/modules/precatur-chat/constants/precatur-chat-reactions.constant';

export const isPrecaturChatReactionEmoji = (emoji: unknown): emoji is string =>
  typeof emoji === 'string' && PRECATUR_CHAT_REACTION_EMOJIS.includes(emoji);

// O que está gravado, limpo: só emojis da lista, ids em texto, sem repetição,
// sem emoji vazio e na ordem da lista (o JSON pode vir de uma versão antiga
// ou ter sido mexido pela API por uma chave de integração)
export const normalizePrecaturChatReactions = (
  value: unknown,
): PrecaturChatReactions => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }

  const stored = value as Record<string, unknown>;
  const reactions: PrecaturChatReactions = {};

  for (const emoji of PRECATUR_CHAT_REACTION_EMOJIS) {
    const memberIds = stored[emoji];

    if (!Array.isArray(memberIds)) {
      continue;
    }

    // Ids em minúsculo: o mesmo membro nunca conta duas vezes
    const uniqueMemberIds = [
      ...new Set(
        memberIds
          .filter(
            (memberId): memberId is string =>
              typeof memberId === 'string' && memberId.length > 0,
          )
          .map((memberId) => memberId.toLowerCase()),
      ),
    ];

    if (uniqueMemberIds.length > 0) {
      reactions[emoji] = uniqueMemberIds;
    }
  }

  return reactions;
};

// Liga/desliga a reação da pessoa: quem já reagiu com o emoji tira, quem não
// reagiu põe. Cada pessoa pode ter várias reações diferentes na mesma
// mensagem (como no Bitrix e nos mensageiros comuns).
export const togglePrecaturChatReaction = (
  value: unknown,
  emoji: string,
  workspaceMemberId: string,
): PrecaturChatReactions => {
  const reactions = normalizePrecaturChatReactions(value);
  const memberId = workspaceMemberId.toLowerCase();
  const current = reactions[emoji] ?? [];
  const hasReacted = current.some(
    (existingId) => existingId.toLowerCase() === memberId,
  );

  const next = hasReacted
    ? current.filter((existingId) => existingId.toLowerCase() !== memberId)
    : [...current, memberId];

  const result: PrecaturChatReactions = {};

  for (const listedEmoji of PRECATUR_CHAT_REACTION_EMOJIS) {
    const memberIds = listedEmoji === emoji ? next : reactions[listedEmoji];

    if (memberIds !== undefined && memberIds.length > 0) {
      result[listedEmoji] = memberIds;
    }
  }

  return result;
};
