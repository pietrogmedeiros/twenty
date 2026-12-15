import { type Attachment } from '@/activities/files/types/Attachment';
import { PrecaturChatMessageItem } from '@/precatur-chat/components/PrecaturChatMessageItem';
import { PRECATUR_CHAT_MESSAGE_EDIT_WINDOW_IN_MS } from '@/precatur-chat/constants/PrecaturChatMessageEditWindow';
import { useEditPrecaturChatMessage } from '@/precatur-chat/hooks/useEditPrecaturChatMessage';
import { type PrecaturChatMessage } from '@/precatur-chat/types/PrecaturChatMessage';
import { type PrecaturChatReadState } from '@/precatur-chat/types/PrecaturChatReadState';
import {
  formatPrecaturChatDay,
  getPrecaturChatDayKey,
} from '@/precatur-chat/utils/formatPrecaturChatDay';
import { getPrecaturChatMemberName } from '@/precatur-chat/utils/getPrecaturChatMemberName';
import { getPrecaturChatMentionedMemberIds } from '@/precatur-chat/utils/getPrecaturChatMentionedMemberIds';
import { buildPrecaturChatMessageUrl } from '@/precatur-chat/utils/buildPrecaturChatMessageUrl';
import { type PartialWorkspaceMember } from '@/settings/roles/types/RoleWithPartialMembers';
import { useCopyToClipboard } from '~/hooks/useCopyToClipboard';
import { styled } from '@linaria/react';
import {
  Fragment,
  type ReactNode,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from 'react';
import { isDefined } from 'twenty-shared/utils';
import { IconCheck } from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';

// Agrupa mensagens seguidas do mesmo autor (só a primeira mostra nome/avatar)
const AUTHOR_GROUP_WINDOW_IN_MS = 5 * 60 * 1000;

// Mensagem aberta por link (ou citação clicada) fica destacada por um tempo
const HIGHLIGHT_DURATION_IN_MS = 4000;

// Relógio da tela: o botão Editar some sozinho quando passam os 15 min
const EDIT_WINDOW_CLOCK_INTERVAL_IN_MS = 30 * 1000;

const StyledScroll = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[1]};
  min-height: 0;
  overflow-y: auto;
  padding: ${themeCssVariables.spacing[4]};
`;

const StyledDaySeparator = styled.div`
  align-self: center;
  background: ${themeCssVariables.background.transparent.light};
  border-radius: ${themeCssVariables.border.radius.pill};
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.sm};
  margin: ${themeCssVariables.spacing[3]} 0;
  padding: ${themeCssVariables.spacing[1]} ${themeCssVariables.spacing[3]};
`;

const StyledSeenBy = styled.div`
  align-items: center;
  align-self: flex-end;
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  font-size: ${themeCssVariables.font.size.xs};
  gap: ${themeCssVariables.spacing[1]};
  margin-top: ${themeCssVariables.spacing[1]};
`;

const StyledEmpty = styled.div`
  align-self: center;
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.md};
  margin: auto;
  text-align: center;
`;

type PrecaturChatMessageListProps = {
  messages: PrecaturChatMessage[];
  readStates: PrecaturChatReadState[];
  attachmentsById: Map<string, Attachment>;
  workspaceMembersById: Map<string, PartialWorkspaceMember>;
  currentWorkspaceMemberId: string | undefined;
  targetRecordLabel: string;
  // Mensagem aberta pelo link ("Copiar link" ou aviso do sino)
  initialHighlightedMessageId?: string | null;
  // Ainda buscando as mensagens: o link espera chegarem antes de desistir
  isLoading?: boolean;
  // Conversa direta: sem editar e sem link de mensagem
  canEditMessages?: boolean;
  canCopyLink?: boolean;
  emptyStateText?: ReactNode;
  onReply?: (message: PrecaturChatMessage) => void;
  onForward?: (message: PrecaturChatMessage) => void;
  onOpenDirectConversation?: (workspaceMemberId: string) => void;
  // Sem a função: sem reagir (workspace sem o campo de reações)
  onToggleReaction?: (message: PrecaturChatMessage, emoji: string) => void;
};

export const PrecaturChatMessageList = ({
  messages,
  readStates,
  attachmentsById,
  workspaceMembersById,
  currentWorkspaceMemberId,
  targetRecordLabel,
  initialHighlightedMessageId,
  isLoading = false,
  canEditMessages = true,
  canCopyLink = true,
  emptyStateText,
  onReply,
  onForward,
  onOpenDirectConversation,
  onToggleReaction,
}: PrecaturChatMessageListProps) => {
  const scrollRef = useRef<HTMLDivElement>(null);
  const lastMessageId = messages.at(-1)?.id;
  const [now, setNow] = useState(() => Date.now());
  const [savingMessageId, setSavingMessageId] = useState<string | null>(null);
  const { editPrecaturChatMessage } = useEditPrecaturChatMessage();
  const { copyToClipboard } = useCopyToClipboard();

  // Rolar até uma mensagem (link ou citação) e destacá-la
  const [jumpTarget, setJumpTarget] = useState<{
    messageId: string;
    isFromLink: boolean;
  } | null>(
    isDefined(initialHighlightedMessageId)
      ? { messageId: initialHighlightedMessageId, isFromLink: true }
      : null,
  );
  const [highlightedMessageId, setHighlightedMessageId] = useState<
    string | null
  >(null);
  // Depois de pular para uma mensagem, a lista fica parada nela até chegar
  // mensagem nova (anexos carregando não puxam de volta para o fim)
  const [pinnedAtLastMessageId, setPinnedAtLastMessageId] = useState<
    string | null
  >(null);

  useEffect(() => {
    if (!isDefined(highlightedMessageId)) {
      return;
    }

    const timeout = setTimeout(
      () => setHighlightedMessageId(null),
      HIGHLIGHT_DURATION_IN_MS,
    );

    return () => clearTimeout(timeout);
  }, [highlightedMessageId]);

  // Nome de quem reagiu (pessoa que saiu do CRM fica "Alguém")
  const getMemberName = (workspaceMemberId: string) => {
    const workspaceMember = workspaceMembersById.get(workspaceMemberId);

    return isDefined(workspaceMember)
      ? getPrecaturChatMemberName(workspaceMember)
      : 'Alguém';
  };

  const jumpToMessage = (messageId: string) => {
    setJumpTarget({ messageId, isFromLink: false });
  };

  useEffect(() => {
    const interval = setInterval(
      () => setNow(Date.now()),
      EDIT_WINDOW_CLOCK_INTERVAL_IN_MS,
    );

    return () => clearInterval(interval);
  }, []);

  const saveMessageEdit = async (
    message: PrecaturChatMessage,
    body: string,
  ) => {
    setSavingMessageId(message.id);

    try {
      return await editPrecaturChatMessage({
        messageId: message.id,
        body,
        hasAttachments: (message.attachmentIds ?? []).length > 0,
        // Como no envio: o autor não menciona a si mesmo
        mentionedWorkspaceMemberIds: getPrecaturChatMentionedMemberIds(
          body,
          [...workspaceMembersById.values()].filter(
            (member) => member.id !== message.createdBy?.workspaceMemberId,
          ),
        ),
      });
    } finally {
      setSavingMessageId(null);
    }
  };

  // Sempre abre/rola para a mensagem mais nova, como em qualquer chat. Anexos
  // e "visualizado por" chegam depois e aumentam a altura: rola de novo.
  // Exceção: link para uma mensagem (ou citação clicada) rola até ela.
  useLayoutEffect(() => {
    const scrollElement = scrollRef.current;

    if (!isDefined(scrollElement)) {
      return;
    }

    if (isDefined(jumpTarget)) {
      // Procura pelo atributo, sem montar seletor com o texto do link (um
      // link colado com aspas quebraria a página)
      const target = Array.from(
        scrollElement.querySelectorAll<HTMLElement>(
          '[data-precatur-chat-message-id]',
        ),
      ).find(
        (element) =>
          element.dataset.precaturChatMessageId === jumpTarget.messageId,
      );

      if (isDefined(target)) {
        // Rola só a lista (scrollIntoView rolaria a página do card junto)
        const containerRect = scrollElement.getBoundingClientRect();
        const targetRect = target.getBoundingClientRect();

        scrollElement.scrollTop +=
          targetRect.top -
          containerRect.top -
          (scrollElement.clientHeight - targetRect.height) / 2;
        setHighlightedMessageId(jumpTarget.messageId);
        setPinnedAtLastMessageId(lastMessageId ?? null);
        setJumpTarget(null);

        return;
      }

      // Citação de mensagem antiga (fora das carregadas): fica onde está
      if (!jumpTarget.isFromLink) {
        setJumpTarget(null);

        return;
      }

      // Link: espera as mensagens chegarem; se não estiver entre elas, abre
      // no fim, como sempre
      if (isLoading || messages.length === 0) {
        return;
      }

      setJumpTarget(null);
    }

    if (isDefined(pinnedAtLastMessageId)) {
      if (pinnedAtLastMessageId === lastMessageId) {
        return;
      }

      // Chegou mensagem nova: volta a acompanhar o fim da conversa
      setPinnedAtLastMessageId(null);
    }

    scrollElement.scrollTop = scrollElement.scrollHeight;
  }, [
    lastMessageId,
    attachmentsById,
    readStates,
    jumpTarget,
    isLoading,
    messages.length,
    pinnedAtLastMessageId,
  ]);

  if (messages.length === 0) {
    return (
      <StyledScroll ref={scrollRef}>
        <StyledEmpty>
          {emptyStateText ?? (
            <>
              Este bate-papo foi criado para discutir {targetRecordLabel}.
              <br />
              Digite @ para mencionar alguém.
            </>
          )}
        </StyledEmpty>
      </StyledScroll>
    );
  }

  const lastOwnMessage = [...messages]
    .reverse()
    .find(
      (message) =>
        message.createdBy?.workspaceMemberId === currentWorkspaceMemberId,
    );

  // Nomes únicos: registros de leitura duplicados não podem repetir a pessoa
  const seenByNames = isDefined(lastOwnMessage)
    ? [
        ...new Set(
          readStates
            .filter(
              (readState) =>
                readState.workspaceMemberId !== currentWorkspaceMemberId &&
                isDefined(readState.lastReadAt) &&
                new Date(readState.lastReadAt).getTime() >=
                  new Date(lastOwnMessage.createdAt).getTime(),
            )
            .map((readState) => {
              const workspaceMember = workspaceMembersById.get(
                readState.workspaceMemberId ?? '',
              );

              return isDefined(workspaceMember)
                ? getPrecaturChatMemberName(workspaceMember)
                : readState.name;
            }),
        ),
      ]
    : [];

  return (
    <StyledScroll ref={scrollRef}>
      {messages.map((message, index) => {
        const previousMessage = messages[index - 1];
        const createdAt = new Date(message.createdAt);
        const isNewDay =
          !isDefined(previousMessage) ||
          getPrecaturChatDayKey(new Date(previousMessage.createdAt)) !==
            getPrecaturChatDayKey(createdAt);

        const authorId = message.createdBy?.workspaceMemberId ?? null;
        const isSameAuthorGroup =
          !isNewDay &&
          isDefined(previousMessage) &&
          previousMessage.createdBy?.workspaceMemberId === authorId &&
          createdAt.getTime() - new Date(previousMessage.createdAt).getTime() <
            AUTHOR_GROUP_WINDOW_IN_MS;

        const mentionedMembers = (message.mentionedWorkspaceMemberIds ?? [])
          .map((memberId) => workspaceMembersById.get(memberId))
          .filter(isDefined)
          .map((member) => ({
            id: member.id,
            name: getPrecaturChatMemberName(member),
          }));

        const isOwn =
          isDefined(authorId) && authorId === currentWorkspaceMemberId;
        // Encaminhada leva o texto da original: não se edita
        const canEdit =
          canEditMessages &&
          isOwn &&
          !isDefined(message.encaminhadaDe) &&
          !isDefined(message.encaminhadaDeMensagemId) &&
          now - createdAt.getTime() <= PRECATUR_CHAT_MESSAGE_EDIT_WINDOW_IN_MS;

        return (
          <Fragment key={message.id}>
            {isNewDay && (
              <StyledDaySeparator>
                {formatPrecaturChatDay(createdAt)}
              </StyledDaySeparator>
            )}
            <PrecaturChatMessageItem
              message={message}
              isOwn={isOwn}
              showAuthor={!isSameAuthorGroup}
              authorAvatarUrl={
                workspaceMembersById.get(authorId ?? '')?.avatarUrl ?? null
              }
              mentionedMembers={mentionedMembers}
              onOpenDirectConversation={onOpenDirectConversation}
              currentWorkspaceMemberId={currentWorkspaceMemberId}
              attachmentsById={attachmentsById}
              canEdit={canEdit}
              isSavingEdit={savingMessageId === message.id}
              onSaveEdit={(body) => saveMessageEdit(message, body)}
              isHighlighted={highlightedMessageId === message.id}
              onReply={isDefined(onReply) ? () => onReply(message) : undefined}
              onForward={
                isDefined(onForward) ? () => onForward(message) : undefined
              }
              onCopyText={() =>
                void copyToClipboard(message.body ?? '', 'Texto copiado')
              }
              onCopyLink={
                canCopyLink
                  ? () => {
                      const url = buildPrecaturChatMessageUrl(message);

                      if (isDefined(url)) {
                        void copyToClipboard(url, 'Link da mensagem copiado');
                      }
                    }
                  : undefined
              }
              onJumpToMessage={jumpToMessage}
              onToggleReaction={
                isDefined(onToggleReaction)
                  ? (emoji) => onToggleReaction(message, emoji)
                  : undefined
              }
              getMemberName={getMemberName}
            />
            {message.id === lastOwnMessage?.id && seenByNames.length > 0 && (
              <StyledSeenBy>
                <IconCheck size={14} />
                Visualizado por {seenByNames.join(', ')}
              </StyledSeenBy>
            )}
          </Fragment>
        );
      })}
    </StyledScroll>
  );
};
