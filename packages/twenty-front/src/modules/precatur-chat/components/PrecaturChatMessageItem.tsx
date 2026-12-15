import { type Attachment } from '@/activities/files/types/Attachment';
import { PrecaturChatEditArea } from '@/precatur-chat/components/PrecaturChatEditArea';
import { PrecaturChatMessageBody } from '@/precatur-chat/components/PrecaturChatMessageBody';
import { PrecaturChatReactionChips } from '@/precatur-chat/components/PrecaturChatReactionChips';
import { PrecaturChatReactionPicker } from '@/precatur-chat/components/PrecaturChatReactionPicker';
import { usePrecaturChatMemberColor } from '@/precatur-chat/hooks/usePrecaturChatMemberColor';
import { type PrecaturChatMessage } from '@/precatur-chat/types/PrecaturChatMessage';
import { formatPrecaturChatTime } from '@/precatur-chat/utils/formatPrecaturChatDay';
import { getPrecaturChatReactionSummaries } from '@/precatur-chat/utils/getPrecaturChatReactionSummaries';
import {
  getPrecaturChatReactionPickerPlacement,
  type PrecaturChatReactionPickerPlacement,
} from '@/precatur-chat/utils/getPrecaturChatReactionPickerPlacement';
import { PrecaturChatForwardIcon } from '@/precatur-chat/components/PrecaturChatForwardIcon';
import { styled } from '@linaria/react';
import { type KeyboardEvent, useState } from 'react';
import { isDefined, getSafeUrl } from 'twenty-shared/utils';
import { useDebouncedCallback } from 'use-debounce';
import { Avatar } from 'twenty-ui/data-display';
import {
  IconArrowBackUp,
  IconChevronDown,
  IconChevronUp,
  IconCopy,
  IconLink,
  IconMoodSmile,
  IconPaperclip,
  IconPencil,
} from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';

// As ações (reagir, responder, encaminhar, copiar) aparecem ao passar o mouse
const MESSAGE_ACTIONS_CLASS_NAME = 'precatur-chat-message-actions';
// Com o seletor de reação aberto, a barra fica visível
const MESSAGE_ACTIONS_OPEN_CLASS_NAME = 'precatur-chat-message-actions-open';

const REACTION_PICKER_CLOSE_DELAY_IN_MS = 300;

const StyledRow = styled.div<{ isOwn: boolean }>`
  align-items: flex-end;
  display: flex;
  flex-direction: ${({ isOwn }) => (isOwn ? 'row-reverse' : 'row')};
  gap: ${themeCssVariables.spacing[2]};
  position: relative;

  &:hover
    .${MESSAGE_ACTIONS_CLASS_NAME},
    &:focus-within
    .${MESSAGE_ACTIONS_CLASS_NAME} {
    opacity: 1;
    pointer-events: auto;
  }
`;

// Fica por cima do balão, no canto: escondida não ocupa largura
const StyledActions = styled.div`
  &.${MESSAGE_ACTIONS_OPEN_CLASS_NAME} {
    opacity: 1;
    pointer-events: auto;
  }

  align-items: center;
  background: ${themeCssVariables.background.primary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.sm};
  display: flex;
  gap: 2px;
  opacity: 0;
  padding: 2px;
  pointer-events: none;
  position: absolute;
  right: ${themeCssVariables.spacing[2]};
  top: -14px;
  transition: opacity 0.1s ease-in-out;
  z-index: 1;
`;

const StyledActionButton = styled.button`
  align-items: center;
  background: none;
  border: none;
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.tertiary};
  cursor: pointer;
  display: flex;
  height: 24px;
  justify-content: center;
  padding: 0;
  width: 24px;

  &:hover {
    background: ${themeCssVariables.background.transparent.light};
    color: ${themeCssVariables.font.color.primary};
  }
`;

// Trecho da mensagem respondida, em cima da resposta
const StyledQuote = styled.button`
  background: ${themeCssVariables.background.transparent.lighter};
  border: none;
  border-left: 3px solid ${themeCssVariables.color.blue};
  border-radius: ${themeCssVariables.border.radius.sm};
  cursor: pointer;
  display: flex;
  flex-direction: column;
  font-family: inherit;
  gap: 2px;
  padding: ${themeCssVariables.spacing[1]} ${themeCssVariables.spacing[2]};
  text-align: left;
`;

const StyledQuoteAuthor = styled.span`
  color: ${themeCssVariables.color.blue};
  font-size: ${themeCssVariables.font.size.xs};
  font-weight: ${themeCssVariables.font.weight.medium};
`;

const StyledQuoteText = styled.span`
  -webkit-box-orient: vertical;
  -webkit-line-clamp: 2;
  color: ${themeCssVariables.font.color.secondary};
  display: -webkit-box;
  font-size: ${themeCssVariables.font.size.sm};
  overflow: hidden;
  white-space: pre-wrap;
  word-break: break-word;
`;

const StyledForwarded = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  font-size: ${themeCssVariables.font.size.xs};
  font-style: italic;
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledAvatarSlot = styled.div`
  flex-shrink: 0;
  width: 24px;
`;

const StyledBubble = styled.div<{ isOwn: boolean; isHighlighted: boolean }>`
  background: ${({ isOwn }) =>
    isOwn
      ? themeCssVariables.accent.quaternary
      : themeCssVariables.background.primary};
  border: 1px solid
    ${({ isOwn }) =>
      isOwn
        ? themeCssVariables.accent.tertiary
        : themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.md};
  box-shadow: ${({ isHighlighted }) =>
    isHighlighted ? `0 0 0 2px ${themeCssVariables.color.blue}` : 'none'};
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[1]};
  max-width: min(560px, 80%);
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
  position: relative;
`;

const StyledAuthor = styled.div`
  color: ${themeCssVariables.color.blue};
  font-size: ${themeCssVariables.font.size.sm};
  font-weight: ${themeCssVariables.font.weight.medium};
`;

// Nome clicável: abre a conversa direta com a pessoa
const StyledAuthorButton = styled.button`
  align-self: flex-start;
  background: none;
  border: none;
  cursor: pointer;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.sm};
  font-weight: ${themeCssVariables.font.weight.medium};
  padding: 0;
  text-align: left;

  &:hover {
    text-decoration: underline;
  }
`;

const StyledAvatarButton = styled.button`
  background: none;
  border: none;
  border-radius: ${themeCssVariables.border.radius.rounded};
  cursor: pointer;
  display: flex;
  padding: 0;
`;

export type PrecaturChatMentionedMember = { id: string; name: string };

const StyledFooter = styled.div`
  align-items: center;
  align-self: flex-end;
  color: ${themeCssVariables.font.color.light};
  display: flex;
  font-size: ${themeCssVariables.font.size.xs};
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledTextButton = styled.button<{ isPrimary?: boolean }>`
  align-items: center;
  background: ${({ isPrimary }) =>
    isPrimary ? themeCssVariables.color.blue : 'none'};
  border: none;
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${({ isPrimary }) =>
    isPrimary
      ? themeCssVariables.font.color.inverted
      : themeCssVariables.font.color.tertiary};
  cursor: pointer;
  display: inline-flex;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.xs};
  gap: 2px;
  padding: 2px ${themeCssVariables.spacing[1]};

  &:disabled {
    cursor: default;
    opacity: 0.4;
  }

  &:hover:not(:disabled) {
    opacity: 0.85;
  }
`;

const StyledEditActions = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: flex-end;
`;

const StyledEditError = styled.div`
  color: ${themeCssVariables.font.color.danger};
  font-size: ${themeCssVariables.font.size.xs};
`;

const StyledAttachmentLink = styled.a`
  align-items: center;
  background: ${themeCssVariables.background.transparent.lighter};
  border: 1px solid ${themeCssVariables.border.color.light};
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.primary};
  display: flex;
  font-size: ${themeCssVariables.font.size.sm};
  gap: ${themeCssVariables.spacing[1]};
  overflow: hidden;
  padding: ${themeCssVariables.spacing[1]} ${themeCssVariables.spacing[2]};
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;

  &:hover {
    background: ${themeCssVariables.background.transparent.light};
  }
`;

const StyledPendingAttachment = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
`;

// Texto antes de cada edição: aparece ao clicar em "editada"
const StyledPreviousVersions = styled.div`
  border-top: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[2]};
  padding-top: ${themeCssVariables.spacing[2]};
`;

const StyledPreviousVersion = styled.div`
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.sm};
  white-space: pre-wrap;
  word-break: break-word;
`;

const StyledPreviousVersionLabel = styled.div`
  color: ${themeCssVariables.font.color.light};
  font-size: ${themeCssVariables.font.size.xs};
`;

const formatPreviousVersionTime = (writtenAt: string) =>
  new Date(writtenAt).toLocaleString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });

type PrecaturChatMessageItemProps = {
  message: PrecaturChatMessage;
  isOwn: boolean;
  showAuthor: boolean;
  authorAvatarUrl: string | null;
  mentionedMembers: PrecaturChatMentionedMember[];
  // Clicar no nome, no avatar ou na menção de alguém abre a conversa direta
  onOpenDirectConversation?: (workspaceMemberId: string) => void;
  currentWorkspaceMemberId?: string;
  attachmentsById: Map<string, Attachment>;
  canEdit: boolean;
  isSavingEdit: boolean;
  onSaveEdit: (body: string) => Promise<boolean>;
  isHighlighted?: boolean;
  onReply?: () => void;
  onForward?: () => void;
  onCopyText?: () => void;
  onCopyLink?: () => void;
  onJumpToMessage?: (messageId: string) => void;
  // Sem a função: sem reagir (workspace sem o campo de reações)
  onToggleReaction?: (emoji: string) => void;
  getMemberName?: (workspaceMemberId: string) => string;
};

export const PrecaturChatMessageItem = ({
  message,
  isOwn,
  showAuthor,
  authorAvatarUrl,
  mentionedMembers,
  onOpenDirectConversation,
  currentWorkspaceMemberId,
  attachmentsById,
  canEdit,
  isSavingEdit,
  onSaveEdit,
  isHighlighted = false,
  onReply,
  onForward,
  onCopyText,
  onCopyLink,
  onJumpToMessage,
  onToggleReaction,
  getMemberName = () => 'Alguém',
}: PrecaturChatMessageItemProps) => {
  const authorName = message.createdBy?.name ?? '';
  const authorId = message.createdBy?.workspaceMemberId ?? null;
  const getMemberColor = usePrecaturChatMemberColor();
  // Mesma semente do avatar: nome e bolinha ficam da mesma cor
  const authorColor = getMemberColor(authorId ?? authorName);
  const canOpenAuthorConversation =
    isDefined(onOpenDirectConversation) && isDefined(authorId) && !isOwn;
  const mentionedNames = mentionedMembers.map((member) => member.name);
  const findMentionedMember = (name: string) =>
    mentionedMembers.find((member) => member.name === name);
  const attachmentIds = message.attachmentIds ?? [];
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [hasEditError, setHasEditError] = useState(false);
  const [showsPreviousVersions, setShowsPreviousVersions] = useState(false);
  const previousVersions = message.versoesAnteriores ?? [];
  const replySnapshot = message.respondeTrecho;
  const forwardOrigin = message.encaminhadaDe;
  const hasBody = isDefined(message.body) && message.body.trim().length > 0;
  const [isReactionPickerOpen, setIsReactionPickerOpen] = useState(false);
  const [reactionPickerPlacement, setReactionPickerPlacement] =
    useState<PrecaturChatReactionPickerPlacement>('above');
  // Sair da mensagem fecha o seletor com uma folga: passar o mouse de raspão
  // pela borda a caminho do emoji não fecha mais
  const closeReactionPickerLater = useDebouncedCallback(
    () => setIsReactionPickerOpen(false),
    REACTION_PICKER_CLOSE_DELAY_IN_MS,
  );

  const reactionSummaries = getPrecaturChatReactionSummaries({
    reactions: message.reacoes,
    currentWorkspaceMemberId,
    getMemberName,
  });

  const canSaveEdit =
    !isSavingEdit &&
    draft.trim() !== (message.body ?? '').trim() &&
    (draft.trim().length > 0 || attachmentIds.length > 0);

  const startEditing = () => {
    setDraft(message.body ?? '');
    setHasEditError(false);
    setIsEditing(true);
  };

  const cancelEditing = () => {
    setIsEditing(false);
    setHasEditError(false);
  };

  const saveEdit = async () => {
    if (!canSaveEdit) {
      return;
    }

    const saved = await onSaveEdit(draft);

    setHasEditError(!saved);

    if (saved) {
      setIsEditing(false);
    }
  };

  const handleEditKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Escape') {
      event.preventDefault();
      cancelEditing();
      return;
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void saveEdit();
    }
  };

  const hasActions =
    !isEditing &&
    (isDefined(onToggleReaction) ||
      isDefined(onReply) ||
      isDefined(onForward) ||
      (hasBody && isDefined(onCopyText)) ||
      isDefined(onCopyLink));

  return (
    <StyledRow
      isOwn={isOwn}
      data-precatur-chat-message-id={message.id}
      onMouseEnter={() => closeReactionPickerLater.cancel()}
      onMouseLeave={() => {
        if (isReactionPickerOpen) {
          closeReactionPickerLater();
        }
      }}
    >
      <StyledAvatarSlot>
        {!isOwn &&
          showAuthor &&
          (canOpenAuthorConversation ? (
            <StyledAvatarButton
              type="button"
              title={`Conversar com ${authorName}`}
              aria-label={`Conversar com ${authorName}`}
              onClick={() => onOpenDirectConversation?.(authorId)}
            >
              <Avatar
                avatarUrl={authorAvatarUrl}
                placeholder={authorName}
                placeholderColorSeed={
                  message.createdBy?.workspaceMemberId ?? ''
                }
                type="rounded"
                size="md"
              />
            </StyledAvatarButton>
          ) : (
            <Avatar
              avatarUrl={authorAvatarUrl}
              placeholder={authorName}
              placeholderColorSeed={message.createdBy?.workspaceMemberId ?? ''}
              type="rounded"
              size="md"
            />
          ))}
      </StyledAvatarSlot>
      <StyledBubble isOwn={isOwn} isHighlighted={isHighlighted}>
        {!isOwn &&
          showAuthor &&
          (canOpenAuthorConversation ? (
            <StyledAuthorButton
              type="button"
              title={`Conversar com ${authorName}`}
              style={{ color: authorColor }}
              onClick={() => onOpenDirectConversation?.(authorId)}
            >
              {authorName}
            </StyledAuthorButton>
          ) : (
            <StyledAuthor style={{ color: authorColor }}>
              {authorName}
            </StyledAuthor>
          ))}
        {isDefined(forwardOrigin) && (
          <StyledForwarded>
            <PrecaturChatForwardIcon size={12} />
            Encaminhada de {forwardOrigin.autorNome}
            {isDefined(forwardOrigin.registroLabel)
              ? ` · ${forwardOrigin.registroLabel}`
              : ''}
          </StyledForwarded>
        )}
        {isDefined(replySnapshot) && (
          <StyledQuote
            type="button"
            title="Ir para a mensagem respondida"
            onClick={() => onJumpToMessage?.(replySnapshot.mensagemId)}
          >
            <StyledQuoteAuthor
              style={{
                color: getMemberColor(
                  replySnapshot.autorId ?? replySnapshot.autorNome,
                ),
              }}
            >
              {replySnapshot.autorNome}
            </StyledQuoteAuthor>
            <StyledQuoteText>
              {replySnapshot.texto.length > 0
                ? replySnapshot.texto
                : replySnapshot.temAnexo
                  ? '[Anexo]'
                  : ''}
            </StyledQuoteText>
          </StyledQuote>
        )}
        {isEditing ? (
          <>
            <PrecaturChatEditArea
              value={draft}
              disabled={isSavingEdit}
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={handleEditKeyDown}
            />
            {hasEditError && (
              <StyledEditError>
                Não foi possível salvar. Confira a conexão; a edição só vale até
                15 minutos depois do envio.
              </StyledEditError>
            )}
            <StyledEditActions>
              <StyledTextButton type="button" onClick={cancelEditing}>
                Cancelar
              </StyledTextButton>
              <StyledTextButton
                type="button"
                isPrimary
                disabled={!canSaveEdit}
                onClick={() => void saveEdit()}
              >
                Salvar
              </StyledTextButton>
            </StyledEditActions>
          </>
        ) : (
          isDefined(message.body) &&
          message.body.length > 0 && (
            <PrecaturChatMessageBody
              body={message.body}
              mentionedNames={mentionedNames}
              getMentionColor={(name) =>
                getMemberColor(findMentionedMember(name)?.id ?? name)
              }
              isMentionClickable={(name) => {
                const member = findMentionedMember(name);

                return (
                  isDefined(member) && member.id !== currentWorkspaceMemberId
                );
              }}
              onMentionClick={
                isDefined(onOpenDirectConversation)
                  ? (name) => {
                      const member = findMentionedMember(name);

                      if (isDefined(member)) {
                        onOpenDirectConversation(member.id);
                      }
                    }
                  : undefined
              }
            />
          )
        )}
        {attachmentIds.map((attachmentId) => {
          const attachment = attachmentsById.get(attachmentId);
          const file = attachment?.file?.[0];

          if (!isDefined(attachment) || !isDefined(file?.url)) {
            return (
              <StyledPendingAttachment key={attachmentId}>
                Anexo indisponível
              </StyledPendingAttachment>
            );
          }

          return (
            <StyledAttachmentLink
              key={attachmentId}
              href={getSafeUrl(file.url)}
              target="_blank"
              rel="noopener noreferrer"
              title={attachment.name}
            >
              <IconPaperclip size={14} />
              {attachment.name}
            </StyledAttachmentLink>
          );
        })}
        <PrecaturChatReactionChips
          summaries={reactionSummaries}
          onToggle={onToggleReaction}
        />
        <StyledFooter>
          {canEdit && !isEditing && (
            <StyledTextButton
              type="button"
              title="Editar mensagem"
              onClick={startEditing}
            >
              <IconPencil size={12} />
              Editar
            </StyledTextButton>
          )}
          {isDefined(message.editedAt) &&
            (previousVersions.length > 0 ? (
              <StyledTextButton
                type="button"
                title="Ver o texto antes da edição"
                onClick={() => setShowsPreviousVersions((shows) => !shows)}
              >
                editada
                {showsPreviousVersions ? (
                  <IconChevronUp size={12} />
                ) : (
                  <IconChevronDown size={12} />
                )}
              </StyledTextButton>
            ) : (
              <span>editada</span>
            ))}
          {formatPrecaturChatTime(new Date(message.createdAt))}
        </StyledFooter>
        {showsPreviousVersions && previousVersions.length > 0 && (
          <StyledPreviousVersions>
            {previousVersions.map((version, index) => (
              <StyledPreviousVersion key={`${version.writtenAt}-${index}`}>
                <StyledPreviousVersionLabel>
                  {index === 0 ? 'Original' : `Edição ${index}`} ·{' '}
                  {formatPreviousVersionTime(version.writtenAt)}
                </StyledPreviousVersionLabel>
                {version.body ?? ''}
              </StyledPreviousVersion>
            ))}
          </StyledPreviousVersions>
        )}
        {hasActions && (
          <StyledActions
            className={
              isReactionPickerOpen
                ? `${MESSAGE_ACTIONS_CLASS_NAME} ${MESSAGE_ACTIONS_OPEN_CLASS_NAME}`
                : MESSAGE_ACTIONS_CLASS_NAME
            }
          >
            {isDefined(onToggleReaction) && (
              <StyledActionButton
                type="button"
                title="Reagir"
                aria-label="Reagir"
                aria-haspopup="menu"
                aria-expanded={isReactionPickerOpen}
                onClick={(event) => {
                  if (!isReactionPickerOpen) {
                    setReactionPickerPlacement(
                      getPrecaturChatReactionPickerPlacement(
                        event.currentTarget,
                      ),
                    );
                  }
                  setIsReactionPickerOpen((isOpen) => !isOpen);
                }}
              >
                <IconMoodSmile size={16} />
              </StyledActionButton>
            )}
            {isDefined(onToggleReaction) && isReactionPickerOpen && (
              <PrecaturChatReactionPicker
                placement={reactionPickerPlacement}
                onSelect={onToggleReaction}
                onClose={() => setIsReactionPickerOpen(false)}
              />
            )}
            {isDefined(onReply) && (
              <StyledActionButton
                type="button"
                title="Responder"
                aria-label="Responder"
                onClick={onReply}
              >
                <IconArrowBackUp size={16} />
              </StyledActionButton>
            )}
            {isDefined(onForward) && (
              <StyledActionButton
                type="button"
                title="Encaminhar"
                aria-label="Encaminhar"
                onClick={onForward}
              >
                <PrecaturChatForwardIcon size={16} />
              </StyledActionButton>
            )}
            {hasBody && isDefined(onCopyText) && (
              <StyledActionButton
                type="button"
                title="Copiar texto"
                aria-label="Copiar texto"
                onClick={onCopyText}
              >
                <IconCopy size={16} />
              </StyledActionButton>
            )}
            {isDefined(onCopyLink) && (
              <StyledActionButton
                type="button"
                title="Copiar link da mensagem"
                aria-label="Copiar link da mensagem"
                onClick={onCopyLink}
              >
                <IconLink size={16} />
              </StyledActionButton>
            )}
          </StyledActions>
        )}
      </StyledBubble>
    </StyledRow>
  );
};
