import { useApolloCoreClient } from '@/object-metadata/hooks/useApolloCoreClient';
import { PRECATUR_DIRECT_CONVERSATIONS_POLL_INTERVAL_IN_MS } from '@/precatur-chat/constants/PrecaturDirectConversationsPollIntervalInMs';
import { PRECATUR_DIRECT_CONVERSATIONS_QUERY } from '@/precatur-chat/graphql/PrecaturDirectConversationsQuery';
import { type PrecaturDirectConversationsResult } from '@/precatur-chat/types/PrecaturDirectChat';
import { useQuery } from '@apollo/client/react';

export const usePrecaturDirectConversations = () => {
  const apolloCoreClient = useApolloCoreClient();
  const { data, refetch } = useQuery<PrecaturDirectConversationsResult>(
    PRECATUR_DIRECT_CONVERSATIONS_QUERY,
    {
      client: apolloCoreClient,
      pollInterval: PRECATUR_DIRECT_CONVERSATIONS_POLL_INTERVAL_IN_MS,
      fetchPolicy: 'cache-and-network',
      // Servidor sem a conversa direta: a função só não aparece
      errorPolicy: 'all',
    },
  );

  const result = data?.precaturDirectConversations;
  const conversations = result?.items ?? [];

  return {
    isEnabled: result?.enabled === true,
    conversations,
    totalUnreadCount: conversations.reduce(
      (total, conversation) => total + conversation.unreadCount,
      0,
    ),
    refetch,
  };
};
