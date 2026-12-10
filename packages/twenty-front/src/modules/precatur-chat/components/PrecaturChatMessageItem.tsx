import { type Attachment } from '@/activities/files/types/Attachment';
import { PrecaturChatMessageBody } from '@/precatur-chat/components/PrecaturChatMessageBody';
import { type PrecaturChatMessage } from '@/precatur-chat/types/PrecaturChatMessage';
import { formatPrecaturChatTime } from '@/precatur-chat/utils/formatPrecaturChatDay';
import { styled } from '@linaria/react';
import { type KeyboardEvent, useState } from 'react';
import { isDefined, getSafeUrl } from 'twenty-shared/utils';
import { Avatar } from 'twenty-ui/data-display';
import {
  IconChevronDown,
  IconChevronUp,
  IconPaperclip,
  IconPencil,
} from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledRow = styled.div<{ isOwn: boolean }>`
  align-items: flex-end;
  display: flex;
  flex-direction: ${({ isOwn }) => (isOwn ? 'row-reverse' : 'row')};
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledAvatarSlot = styled.div`
  flex-shrink: 0;
  width: 24px;
`;

const StyledBubble = styled.div<{ isOwn: boolean }>`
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
  box-sizing: border-box;
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[1]};
  max-width: min(560px, 80%);
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
`;

const StyledAuthor = styled.div`
  color: ${themeCssVariables.color.blue};
  font-size: ${themeCssVariables.font.size.sm};
  font-weight: ${themeCssVariables.font.weight.medium};
`;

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

const StyledEditArea = styled.textarea`
  background: ${themeCssVariables.background.primary};
  border: 1px solid ${themeCssVariables.color.blue};
  border-radius: ${themeCssVariables.border.radius.sm};
  box-sizing: border-box;
  color: ${themeCssVariables.font.color.primary};
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.md};
  line-height: ${themeCssVariables.text.lineHeight.lg};
  min-height: 64px;
  min-width: 280px;
  outline: none;
  padding: ${themeCssVariables.spacing[1]} ${themeCssVariables.spacing[2]};
  resize: vertical;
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
  mentionedNames: string[];
  attachmentsById: Map<string, Attachment>;
  canEdit: boolean;
  isSavingEdit: boolean;
  onSaveEdit: (body: string) => Promise<boolean>;
};

export const PrecaturChatMessageItem = ({
  message,
  isOwn,
  showAuthor,
  authorAvatarUrl,
  mentionedNames,
  attachmentsById,
  canEdit,
  isSavingEdit,
  onSaveEdit,
}: PrecaturChatMessageItemProps) => {
  const authorName = message.createdBy?.name ?? '';
  const attachmentIds = message.attachmentIds ?? [];
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [hasEditError, setHasEditError] = useState(false);
  const [showsPreviousVersions, setShowsPreviousVersions] = useState(false);
  const previousVersions = message.versoesAnteriores ?? [];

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

  return (
    <StyledRow isOwn={isOwn}>
      <StyledAvatarSlot>
        {!isOwn && showAuthor && (
          <Avatar
            avatarUrl={authorAvatarUrl}
            placeholder={authorName}
            placeholderColorSeed={message.createdBy?.workspaceMemberId ?? ''}
            type="rounded"
            size="md"
          />
        )}
      </StyledAvatarSlot>
      <StyledBubble isOwn={isOwn}>
        {!isOwn && showAuthor && <StyledAuthor>{authorName}</StyledAuthor>}
        {isEditing ? (
          <>
            <StyledEditArea
              value={draft}
              autoFocus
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
      </StyledBubble>
    </StyledRow>
  );
};
