import { useApolloCoreClient } from '@/object-metadata/hooks/useApolloCoreClient';
import { TOGGLE_PRECATUR_CHAT_REACTION_MUTATION } from '@/precatur-chat/graphql/TogglePrecaturChatReactionMutation';
import { type PrecaturChatMessage } from '@/precatur-chat/types/PrecaturChatMessage';
import { type PrecaturChatReactions } from '@/precatur-chat/types/PrecaturChatReactions';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { useMutation } from '@apollo/client/react';
import { useCallback, useEffect, useMemo, useState } from 'react';

type TogglePrecaturChatReactionResult = {
  togglePrecaturChatReaction: PrecaturChatReactions;
};

// Reagir no chat de um registro. A resposta da mutation já traz as reações
// da mensagem: elas aparecem na hora, por cima da lista, até a lista
// recarregar (o tempo real avisa todas as telas abertas, inclusive esta).
export const useTogglePrecaturChatReaction = (
  messages: PrecaturChatMessage[],
) => {
  const apolloCoreClient = useApolloCoreClient();
  const { enqueueErrorSnackBar } = useSnackBar();
  const [toggleMutation] = useMutation<TogglePrecaturChatReactionResult>(
    TOGGLE_PRECATUR_CHAT_REACTION_MUTATION,
    { client: apolloCoreClient },
  );
  // Clique repetido no mesmo emoji enquanto o primeiro não voltou: ignora
  const [pendingKeys, setPendingKeys] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const [reactionsByMessageId, setReactionsByMessageId] = useState<
    Map<string, PrecaturChatReactions>
  >(() => new Map());

  // Lista recarregada: o que veio do servidor volta a valer
  useEffect(() => {
    setReactionsByMessageId(new Map());
  }, [messages]);

  const toggleReaction = useCallback(
    async (message: PrecaturChatMessage, emoji: string) => {
      const pendingKey = `${message.id}:${emoji}`;

      if (pendingKeys.has(pendingKey)) {
        return;
      }

      setPendingKeys((previous) => new Set(previous).add(pendingKey));

      try {
        const { data } = await toggleMutation({
          variables: { messageId: message.id, emoji },
        });
        const reactions = data?.togglePrecaturChatReaction;

        if (reactions !== undefined) {
          setReactionsByMessageId((previous) =>
            new Map(previous).set(message.id, reactions),
          );
        }
      } catch (error) {
        enqueueErrorSnackBar({
          message:
            error instanceof Error
              ? `Não foi possível reagir: ${error.message}`
              : 'Não foi possível reagir à mensagem',
        });
      } finally {
        setPendingKeys((previous) => {
          const next = new Set(previous);

          next.delete(pendingKey);

          return next;
        });
      }
    },
    [enqueueErrorSnackBar, pendingKeys, toggleMutation],
  );

  const messagesWithReactions = useMemo(
    () =>
      reactionsByMessageId.size === 0
        ? messages
        : messages.map((message) => {
            const reactions = reactionsByMessageId.get(message.id);

            return reactions === undefined
              ? message
              : { ...message, reacoes: reactions };
          }),
    [messages, reactionsByMessageId],
  );

  return { messagesWithReactions, toggleReaction };
};
