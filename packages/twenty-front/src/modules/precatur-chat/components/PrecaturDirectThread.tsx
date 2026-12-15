import { currentWorkspaceMemberState } from '@/auth/states/currentWorkspaceMemberState';
import { currentWorkspaceMembersState } from '@/auth/states/currentWorkspaceMembersState';
import {
  PrecaturChatComposer,
  type PrecaturChatComposerReplyTarget,
} from '@/precatur-chat/components/PrecaturChatComposer';
import { PrecaturChatMessageList } from '@/precatur-chat/components/PrecaturChatMessageList';
import { PRECATUR_DIRECT_TARGET_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturDirectTargetObjectName';
import { usePrecaturDirectThread } from '@/precatur-chat/hooks/usePrecaturDirectThread';
import { type PrecaturChatMessage } from '@/precatur-chat/types/PrecaturChatMessage';
import { type PrecaturChatReadState } from '@/precatur-chat/types/PrecaturChatReadState';
import { mapPrecaturDirectMessageToChatMessage } from '@/precatur-chat/utils/mapPrecaturDirectMessageToChatMessage';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { styled } from '@linaria/react';
import { useEffect, useMemo, useState, useRef } from 'react';
import { isDefined } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const REPLY_PREVIEW_MAX_LENGTH = 140;

const StyledThread = styled.div`
  background: ${themeCssVariables.background.secondary};
  display: flex;
  flex: 1;
  flex-direction: column;
  height: 100%;
  min-height: 0;
  position: relative;
  width: 100%;
`;

type PrecaturDirectThreadProps = {
  otherMemberId: string;
  otherMemberName: string;
};

// Conversa direta: só as duas pessoas. Sem anexo, sem menção, sem editar e
// sem encaminhar nesta primeira versão; reagir, responder e copiar texto
// valem.
export const PrecaturDirectThread = ({
  otherMemberId,
  otherMemberName,
}: PrecaturDirectThreadProps) => {
  const threadRef = useRef<HTMLDivElement>(null);
  const currentWorkspaceMember = useAtomStateValue(currentWorkspaceMemberState);
  const currentWorkspaceMembers = useAtomStateValue(
    currentWorkspaceMembersState,
  );
  const {
    messages,
    otherLastReadAt,
    reactionsEnabled,
    isLoading,
    sendMessage,
    toggleReaction,
    markAsRead,
  } = usePrecaturDirectThread(otherMemberId);
  const { enqueueErrorSnackBar } = useSnackBar();
  const [isSending, setIsSending] = useState(false);
  const [replyTarget, setReplyTarget] =
    useState<PrecaturChatComposerReplyTarget | null>(null);

  const workspaceMembersById = useMemo(
    () =>
      new Map(
        currentWorkspaceMembers.map((workspaceMember) => [
          workspaceMember.id,
          workspaceMember,
        ]),
      ),
    [currentWorkspaceMembers],
  );

  const chatMessages = useMemo(
    () =>
      messages.map((message) =>
        mapPrecaturDirectMessageToChatMessage(message, otherMemberId),
      ),
    [messages, otherMemberId],
  );

  // "Visualizado por" usa até quando a outra pessoa leu
  const readStates = useMemo<PrecaturChatReadState[]>(
    () =>
      isDefined(otherLastReadAt)
        ? [
            {
              __typename: 'PrecaturDirectReadState',
              id: `direct-read-${otherMemberId}`,
              workspaceMemberId: otherMemberId,
              targetObjectNameSingular: PRECATUR_DIRECT_TARGET_OBJECT_NAME,
              targetRecordId: otherMemberId,
              lastReadAt: otherLastReadAt,
            },
          ]
        : [],
    [otherLastReadAt, otherMemberId],
  );

  // Mapa estável (um novo a cada render faria a lista rolar sem parar)
  const noAttachments = useMemo(() => new Map(), []);

  const lastMessageAt = messages.at(-1)?.createdAt;

  // Abrir a conversa (ou receber mensagem com ela aberta) conta como lido
  useEffect(() => {
    if (isDefined(lastMessageAt)) {
      markAsRead(lastMessageAt).catch(() => undefined);
    }
  }, [lastMessageAt, markAsRead]);

  const handleReply = (message: PrecaturChatMessage) => {
    const body = (message.body ?? '').replace(/\s+/g, ' ').trim();

    setReplyTarget({
      messageId: message.id,
      authorName: message.createdBy?.name?.trim() || otherMemberName,
      text: body.slice(0, REPLY_PREVIEW_MAX_LENGTH),
    });
  };

  // Clique repetido no mesmo emoji enquanto o primeiro não voltou: ignora
  const [pendingReactionKeys, setPendingReactionKeys] = useState<
    ReadonlySet<string>
  >(() => new Set());

  const handleToggleReaction = async (
    message: PrecaturChatMessage,
    emoji: string,
  ) => {
    const pendingKey = `${message.id}:${emoji}`;

    if (pendingReactionKeys.has(pendingKey)) {
      return;
    }

    setPendingReactionKeys((previous) => new Set(previous).add(pendingKey));

    try {
      await toggleReaction(message.id, emoji);
    } catch (error) {
      enqueueErrorSnackBar({
        message:
          error instanceof Error
            ? `Não foi possível reagir: ${error.message}`
            : 'Não foi possível reagir à mensagem',
      });
    } finally {
      setPendingReactionKeys((previous) => {
        const next = new Set(previous);

        next.delete(pendingKey);

        return next;
      });
    }
  };

  const handleSend = async ({
    body,
    replyToMessageId,
  }: {
    body: string;
    replyToMessageId?: string;
  }) => {
    setIsSending(true);

    try {
      await sendMessage({ body, replyToMessageId });

      return true;
    } catch (error) {
      enqueueErrorSnackBar({
        message:
          error instanceof Error
            ? `Não foi possível enviar: ${error.message}`
            : 'Não foi possível enviar a mensagem',
      });

      return false;
    } finally {
      setIsSending(false);
    }
  };

  return (
    <StyledThread ref={threadRef}>
      <PrecaturChatMessageList
        messages={chatMessages}
        readStates={readStates}
        attachmentsById={noAttachments}
        workspaceMembersById={workspaceMembersById}
        currentWorkspaceMemberId={currentWorkspaceMember?.id}
        targetRecordLabel={otherMemberName}
        isLoading={isLoading}
        canEditMessages={false}
        canCopyLink={false}
        emptyStateText={
          <>
            Conversa direta com {otherMemberName}.
            <br />
            Só vocês dois veem estas mensagens.
          </>
        }
        onReply={handleReply}
        onToggleReaction={
          reactionsEnabled
            ? (message, emoji) => void handleToggleReaction(message, emoji)
            : undefined
        }
      />
      <PrecaturChatComposer
        workspaceMembers={[]}
        isSending={isSending}
        onSend={handleSend}
        replyTarget={replyTarget}
        onCancelReply={() => setReplyTarget(null)}
        canAttach={false}
        placeholder={`Mensagem para ${otherMemberName}`}
        dropTargetRef={threadRef}
      />
    </StyledThread>
  );
};
