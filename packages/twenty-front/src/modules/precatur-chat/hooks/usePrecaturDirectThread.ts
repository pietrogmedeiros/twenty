import { useApolloCoreClient } from '@/object-metadata/hooks/useApolloCoreClient';
import { PRECATUR_DIRECT_THREAD_POLL_INTERVAL_IN_MS } from '@/precatur-chat/constants/PrecaturDirectThreadPollIntervalInMs';
import { PRECATUR_DIRECT_CONVERSATIONS_QUERY } from '@/precatur-chat/graphql/PrecaturDirectConversationsQuery';
import { MARK_PRECATUR_DIRECT_CONVERSATION_AS_READ_MUTATION } from '@/precatur-chat/graphql/MarkPrecaturDirectConversationAsReadMutation';
import { PRECATUR_DIRECT_THREAD_QUERY } from '@/precatur-chat/graphql/PrecaturDirectThreadQuery';
import { SEND_PRECATUR_DIRECT_MESSAGE_MUTATION } from '@/precatur-chat/graphql/SendPrecaturDirectMessageMutation';
import { TOGGLE_PRECATUR_DIRECT_REACTION_MUTATION } from '@/precatur-chat/graphql/TogglePrecaturDirectReactionMutation';
import { type PrecaturDirectThreadResult } from '@/precatur-chat/types/PrecaturDirectChat';
import { useMutation, useQuery } from '@apollo/client/react';
import { useCallback } from 'react';

export const usePrecaturDirectThread = (otherMemberId: string) => {
  const apolloCoreClient = useApolloCoreClient();
  const { data, loading, refetch } = useQuery<PrecaturDirectThreadResult>(
    PRECATUR_DIRECT_THREAD_QUERY,
    {
      client: apolloCoreClient,
      variables: { otherMemberId },
      pollInterval: PRECATUR_DIRECT_THREAD_POLL_INTERVAL_IN_MS,
      fetchPolicy: 'cache-and-network',
    },
  );

  // Depois de enviar ou ler, a lista de conversas (e o contador) atualiza
  const refetchQueries = [{ query: PRECATUR_DIRECT_CONVERSATIONS_QUERY }];
  const [sendMutation] = useMutation(SEND_PRECATUR_DIRECT_MESSAGE_MUTATION, {
    client: apolloCoreClient,
    refetchQueries,
  });
  const [toggleReactionMutation] = useMutation(
    TOGGLE_PRECATUR_DIRECT_REACTION_MUTATION,
    { client: apolloCoreClient },
  );
  const [markAsReadMutation] = useMutation(
    MARK_PRECATUR_DIRECT_CONVERSATION_AS_READ_MUTATION,
    { client: apolloCoreClient, refetchQueries },
  );

  const sendMessage = useCallback(
    async ({
      body,
      replyToMessageId,
    }: {
      body: string;
      replyToMessageId?: string;
    }) => {
      await sendMutation({
        variables: {
          otherMemberId,
          body,
          replyToMessageId: replyToMessageId ?? null,
        },
      });
      await refetch();
    },
    [otherMemberId, refetch, sendMutation],
  );

  // Liga/desliga a minha reação; a conversa recarrega em seguida (a outra
  // pessoa vê na próxima atualização automática)
  const toggleReaction = useCallback(
    async (messageId: string, emoji: string) => {
      await toggleReactionMutation({
        variables: { otherMemberId, messageId, emoji },
      });
      await refetch();
    },
    [otherMemberId, refetch, toggleReactionMutation],
  );

  // Lido até a última mensagem que a tela mostrou
  const markAsRead = useCallback(
    async (upTo: string) => {
      await markAsReadMutation({ variables: { otherMemberId, upTo } });
    },
    [markAsReadMutation, otherMemberId],
  );

  const thread = data?.precaturDirectThread;

  return {
    messages: thread?.messages ?? [],
    otherLastReadAt: thread?.otherLastReadAt ?? null,
    reactionsEnabled: thread?.reactionsEnabled === true,
    isLoading: loading && !data,
    sendMessage,
    toggleReaction,
    markAsRead,
  };
};
