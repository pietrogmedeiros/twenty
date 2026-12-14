import { useApolloCoreClient } from '@/object-metadata/hooks/useApolloCoreClient';
import { PRECATUR_DIRECT_THREAD_POLL_INTERVAL_IN_MS } from '@/precatur-chat/constants/PrecaturDirectThreadPollIntervalInMs';
import { PRECATUR_DIRECT_CONVERSATIONS_QUERY } from '@/precatur-chat/graphql/PrecaturDirectConversationsQuery';
import { MARK_PRECATUR_DIRECT_CONVERSATION_AS_READ_MUTATION } from '@/precatur-chat/graphql/MarkPrecaturDirectConversationAsReadMutation';
import { PRECATUR_DIRECT_THREAD_QUERY } from '@/precatur-chat/graphql/PrecaturDirectThreadQuery';
import { SEND_PRECATUR_DIRECT_MESSAGE_MUTATION } from '@/precatur-chat/graphql/SendPrecaturDirectMessageMutation';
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
    isLoading: loading && !data,
    sendMessage,
    markAsRead,
  };
};
