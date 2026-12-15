import { PRECATUR_CHAT_REACTION_EMOJIS } from '@/precatur-chat/constants/PrecaturChatReactionEmojis';
import { type PrecaturChatReactions } from '@/precatur-chat/types/PrecaturChatReactions';

export type PrecaturChatReactionSummary = {
  emoji: string;
  count: number;
  isMine: boolean;
  // Para o "title" do chip: quem reagiu ("Você" primeiro)
  names: string[];
};

// Chips embaixo da mensagem, na ordem da lista fixa; emoji sem ninguém some
export const getPrecaturChatReactionSummaries = ({
  reactions,
  currentWorkspaceMemberId,
  getMemberName,
}: {
  reactions: PrecaturChatReactions | null | undefined;
  currentWorkspaceMemberId: string | undefined;
  getMemberName: (workspaceMemberId: string) => string;
}): PrecaturChatReactionSummary[] =>
  PRECATUR_CHAT_REACTION_EMOJIS.flatMap(({ emoji }) => {
    const memberIds = [...new Set(reactions?.[emoji] ?? [])];

    if (memberIds.length === 0) {
      return [];
    }

    const ownId = currentWorkspaceMemberId?.toLowerCase();
    const isMine = memberIds.some(
      (memberId) => memberId.toLowerCase() === ownId,
    );
    const otherNames = memberIds
      .filter((memberId) => memberId.toLowerCase() !== ownId)
      .map(getMemberName);

    return [
      {
        emoji,
        count: memberIds.length,
        isMine,
        names: isMine ? ['Você', ...otherNames] : otherNames,
      },
    ];
  });
