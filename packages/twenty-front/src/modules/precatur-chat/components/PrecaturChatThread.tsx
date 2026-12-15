import { currentWorkspaceMemberState } from '@/auth/states/currentWorkspaceMemberState';
import { currentWorkspaceMembersState } from '@/auth/states/currentWorkspaceMembersState';
import {
  PrecaturChatComposer,
  type PrecaturChatComposerReplyTarget,
} from '@/precatur-chat/components/PrecaturChatComposer';
import { PrecaturChatForwardPicker } from '@/precatur-chat/components/PrecaturChatForwardPicker';
import { PrecaturChatMessageList } from '@/precatur-chat/components/PrecaturChatMessageList';
import { usePrecaturChatAttachments } from '@/precatur-chat/hooks/usePrecaturChatAttachments';
import { usePrecaturChatMessageRecordGqlFields } from '@/precatur-chat/hooks/usePrecaturChatMessageRecordGqlFields';
import { useTogglePrecaturChatReaction } from '@/precatur-chat/hooks/useTogglePrecaturChatReaction';
import { usePrecaturChatMessages } from '@/precatur-chat/hooks/usePrecaturChatMessages';
import { usePrecaturDirectConversations } from '@/precatur-chat/hooks/usePrecaturDirectConversations';
import { PRECATUR_DIRECT_SEARCH_PARAM } from '@/precatur-chat/constants/PrecaturDirectSearchParam';
import { usePrecaturChatReadStates } from '@/precatur-chat/hooks/usePrecaturChatReadStates';
import { useSendPrecaturChatMessage } from '@/precatur-chat/hooks/useSendPrecaturChatMessage';
import { useUploadPrecaturChatAttachment } from '@/precatur-chat/hooks/useUploadPrecaturChatAttachment';
import { type PrecaturChatMessage } from '@/precatur-chat/types/PrecaturChatMessage';
import { type PrecaturChatTarget } from '@/precatur-chat/types/PrecaturChatTarget';
import { getPrecaturChatThreadKey } from '@/precatur-chat/utils/getPrecaturChatThreadKey';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { styled } from '@linaria/react';
import { useEffect, useMemo, useState, useRef } from 'react';
import { useNavigate } from 'react-router-dom';
import { AppPath } from 'twenty-shared/types';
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

type PrecaturChatThreadProps = PrecaturChatTarget & {
  targetRecordLabel: string;
  // Mensagem aberta pelo link ("Copiar link" ou aviso do sino)
  highlightedMessageId?: string | null;
  // Conversa aberta por link sem o nome do registro: avisa o nome achado
  onTargetRecordLabelResolved?: (label: string) => void;
};

const buildReplyTarget = (
  message: PrecaturChatMessage,
): PrecaturChatComposerReplyTarget => {
  const body = (message.body ?? '').replace(/\s+/g, ' ').trim();

  return {
    messageId: message.id,
    authorName: message.createdBy?.name?.trim() || 'Sistema',
    text:
      body.length > 0
        ? body.slice(0, REPLY_PREVIEW_MAX_LENGTH)
        : (message.attachmentIds ?? []).length > 0
          ? '[Anexo]'
          : '',
  };
};

export const PrecaturChatThread = ({
  targetObjectNameSingular,
  targetRecordId,
  targetRecordLabel,
  highlightedMessageId,
  onTargetRecordLabelResolved,
}: PrecaturChatThreadProps) => {
  const threadRef = useRef<HTMLDivElement>(null);
  const target = { targetObjectNameSingular, targetRecordId };

  const currentWorkspaceMember = useAtomStateValue(currentWorkspaceMemberState);
  const currentWorkspaceMembers = useAtomStateValue(
    currentWorkspaceMembersState,
  );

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

  // Não sugere a própria pessoa na lista de menções
  const mentionableMembers = useMemo(
    () =>
      currentWorkspaceMembers.filter(
        (workspaceMember) => workspaceMember.id !== currentWorkspaceMember?.id,
      ),
    [currentWorkspaceMember?.id, currentWorkspaceMembers],
  );

  const { messages, loading: isLoadingMessages } =
    usePrecaturChatMessages(target);
  const { readStates, markAsRead } = usePrecaturChatReadStates(target);
  const { canReply, canForward, canReact } =
    usePrecaturChatMessageRecordGqlFields();
  const { messagesWithReactions, toggleReaction } =
    useTogglePrecaturChatReaction(messages);
  const { isEnabled: isDirectChatEnabled } = usePrecaturDirectConversations();
  const navigate = useNavigate();

  // Clicar no nome de alguém abre a conversa direta com a pessoa
  const openDirectConversation = (workspaceMemberId: string) => {
    if (workspaceMemberId === currentWorkspaceMember?.id) {
      return;
    }

    navigate(
      `${AppPath.PrecaturChats}?${PRECATUR_DIRECT_SEARCH_PARAM}=${encodeURIComponent(workspaceMemberId)}`,
    );
  };

  const attachmentIds = useMemo(
    () => messages.flatMap((message) => message.attachmentIds ?? []),
    [messages],
  );
  const attachmentsById = usePrecaturChatAttachments(attachmentIds);

  const lastMessageCreatedAt = messages.at(-1)?.createdAt;

  // Abrir a conversa (ou receber mensagem com ela aberta) conta como lido
  useEffect(() => {
    if (isDefined(lastMessageCreatedAt)) {
      // Falha ao registrar leitura só afeta o "visualizado"; não interrompe o chat
      markAsRead(lastMessageCreatedAt).catch(() => undefined);
    }
  }, [lastMessageCreatedAt, markAsRead]);

  // Conversa aberta por link sem o nome do registro: usa o da mensagem mais
  // nova (o registro pode ter sido renomeado)
  const labelFromMessages = messages.findLast((message) =>
    isDefined(message.targetRecordLabel),
  )?.targetRecordLabel;
  const effectiveTargetRecordLabel =
    targetRecordLabel || labelFromMessages || 'Registro';

  useEffect(() => {
    if (!isDefined(targetRecordLabel) || targetRecordLabel === '') {
      if (isDefined(labelFromMessages)) {
        onTargetRecordLabelResolved?.(labelFromMessages);
      }
    }
  }, [labelFromMessages, onTargetRecordLabelResolved, targetRecordLabel]);

  const { sendPrecaturChatMessage } = useSendPrecaturChatMessage({
    ...target,
    targetRecordLabel: effectiveTargetRecordLabel,
  });
  const { uploadPrecaturChatAttachment } = useUploadPrecaturChatAttachment();
  const { enqueueErrorSnackBar } = useSnackBar();
  const [isSending, setIsSending] = useState(false);
  const [replyTarget, setReplyTarget] =
    useState<PrecaturChatComposerReplyTarget | null>(null);
  const [messageToForward, setMessageToForward] =
    useState<PrecaturChatMessage | null>(null);

  const handleSend = async ({
    body,
    mentionedWorkspaceMemberIds,
    files,
    replyToMessageId,
  }: {
    body: string;
    mentionedWorkspaceMemberIds: string[];
    files: File[];
    replyToMessageId?: string;
  }) => {
    setIsSending(true);

    try {
      const uploadedAttachmentIds: string[] = [];

      for (const file of files) {
        uploadedAttachmentIds.push(
          await uploadPrecaturChatAttachment(file, target),
        );
      }

      await sendPrecaturChatMessage({
        body,
        mentionedWorkspaceMemberIds,
        attachmentIds: uploadedAttachmentIds,
        replyToMessageId,
      });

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
        messages={messagesWithReactions}
        readStates={readStates}
        attachmentsById={attachmentsById}
        workspaceMembersById={workspaceMembersById}
        currentWorkspaceMemberId={currentWorkspaceMember?.id}
        targetRecordLabel={effectiveTargetRecordLabel}
        initialHighlightedMessageId={highlightedMessageId}
        isLoading={isLoadingMessages}
        onReply={
          canReply
            ? (message) => setReplyTarget(buildReplyTarget(message))
            : undefined
        }
        onForward={canForward ? setMessageToForward : undefined}
        onToggleReaction={
          canReact
            ? (message, emoji) => void toggleReaction(message, emoji)
            : undefined
        }
        onOpenDirectConversation={
          isDirectChatEnabled ? openDirectConversation : undefined
        }
      />
      <PrecaturChatComposer
        workspaceMembers={mentionableMembers}
        isSending={isSending}
        onSend={handleSend}
        replyTarget={replyTarget}
        onCancelReply={() => setReplyTarget(null)}
        dropTargetRef={threadRef}
      />
      {isDefined(messageToForward) && (
        <PrecaturChatForwardPicker
          message={messageToForward}
          currentThreadKey={getPrecaturChatThreadKey(target)}
          onClose={() => setMessageToForward(null)}
        />
      )}
    </StyledThread>
  );
};
