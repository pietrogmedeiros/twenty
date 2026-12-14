import { v5 } from 'uuid';

import { PRECATUR_DIRECT_CONVERSATION_NAMESPACE } from 'src/modules/precatur-direct-chat/constants/precatur-direct-chat.constants';

export type PrecaturDirectPair = {
  conversationId: string;
  memberAId: string;
  memberBId: string;
  // Lado de quem está logado ('A' ou 'B'): define qual "lido até" é dele
  ownSide: 'A' | 'B';
};

// O par é guardado em ordem (A < B), em minúsculas, para que a conversa de
// Ana com Bruno seja a mesma de Bruno com Ana. O id depende de um segredo do
// servidor (APP_SECRET): sem ele, ninguém calcula o id da conversa de outras
// pessoas para tentar chegar nela por outro caminho.
export const getPrecaturDirectPair = (
  ownMemberId: string,
  otherMemberId: string,
  serverSecret: string,
): PrecaturDirectPair => {
  const own = ownMemberId.toLowerCase();
  const other = otherMemberId.toLowerCase();
  const [memberAId, memberBId] = own < other ? [own, other] : [other, own];

  return {
    conversationId: v5(
      `${memberAId}:${memberBId}`,
      v5(serverSecret, PRECATUR_DIRECT_CONVERSATION_NAMESPACE),
    ),
    memberAId,
    memberBId,
    ownSide: own === memberAId ? 'A' : 'B',
  };
};
