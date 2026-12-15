import { PRECATUR_CHAT_REACTION_EMOJIS } from '@/precatur-chat/constants/PrecaturChatReactionEmojis';
import { type PrecaturChatReactions } from '@/precatur-chat/types/PrecaturChatReactions';

// O JSON vem cru do banco (mensagemChat.reacoes): qualquer coisa que não seja
// { emoji da lista: [ids em texto] } é ignorada, para não quebrar a tela.
// Ids em minúsculo e sem repetição, como no servidor.
export const normalizePrecaturChatReactions = (
  value: unknown,
): PrecaturChatReactions => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return {};
  }

  const stored = value as Record<string, unknown>;
  const reactions: PrecaturChatReactions = {};

  for (const { emoji } of PRECATUR_CHAT_REACTION_EMOJIS) {
    const memberIds = stored[emoji];

    if (!Array.isArray(memberIds)) {
      continue;
    }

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
