import { PrecaturChatMentionMenu } from '@/precatur-chat/components/PrecaturChatMentionMenu';
import { PrecaturChatPendingFileChip } from '@/precatur-chat/components/PrecaturChatPendingFileChip';
import { usePrecaturChatMentions } from '@/precatur-chat/hooks/usePrecaturChatMentions';
import { usePrecaturTextFieldFocus } from '@/precatur-chat/hooks/usePrecaturTextFieldFocus';
import { type SendPrecaturChatMessageInput } from '@/precatur-chat/hooks/useSendPrecaturChatMessage';
import { getPrecaturChatMentionedMemberIds } from '@/precatur-chat/utils/getPrecaturChatMentionedMemberIds';
import {
  getPrecaturChatTransferFiles,
  isPrecaturChatFileDrag,
  shouldPastePrecaturChatFiles,
} from '@/precatur-chat/utils/getPrecaturChatTransferFiles';
import { type PartialWorkspaceMember } from '@/settings/roles/types/RoleWithPartialMembers';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { FocusComponentType } from '@/ui/utilities/focus/types/FocusComponentType';
import { styled } from '@linaria/react';
import {
  type ChangeEvent,
  type ClipboardEvent,
  type KeyboardEvent,
  type RefObject,
  useCallback,
  useEffect,
  useRef,
  useState,
} from 'react';
import { isDefined } from 'twenty-shared/utils';
import {
  IconArrowBackUp,
  IconPaperclip,
  IconSend,
  IconX,
} from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledContainer = styled.div`
  border-top: 1px solid ${themeCssVariables.border.color.light};
  box-sizing: border-box;
  padding: ${themeCssVariables.spacing[3]} ${themeCssVariables.spacing[4]};
`;

const StyledBox = styled.div<{ isDragActive?: boolean }>`
  background: ${({ isDragActive }) =>
    isDragActive
      ? themeCssVariables.background.transparent.blue
      : themeCssVariables.background.primary};
  border: 1px ${({ isDragActive }) => (isDragActive ? 'dashed' : 'solid')}
    ${({ isDragActive }) =>
      isDragActive
        ? themeCssVariables.color.blue
        : themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.md};
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
  position: relative;

  &:focus-within {
    border-color: ${themeCssVariables.color.blue};
  }
`;

const StyledDropHint = styled.span`
  color: ${themeCssVariables.color.blue};
  font-size: ${themeCssVariables.font.size.sm};
  font-weight: ${themeCssVariables.font.weight.medium};
`;

const StyledTextArea = styled.textarea`
  background: none;
  border: none;
  color: ${themeCssVariables.font.color.primary};
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.md};
  line-height: ${themeCssVariables.text.lineHeight.lg};
  max-height: 160px;
  outline: none;
  resize: none;

  &::placeholder {
    color: ${themeCssVariables.font.color.light};
  }
`;

const StyledToolbar = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
`;

const StyledPendingFiles = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledIconButton = styled.button<{ isPrimary?: boolean }>`
  align-items: center;
  background: ${({ isPrimary }) =>
    isPrimary ? themeCssVariables.color.blue : 'none'};
  border: none;
  border-radius: ${themeCssVariables.border.radius.rounded};
  color: ${({ isPrimary }) =>
    isPrimary
      ? themeCssVariables.font.color.inverted
      : themeCssVariables.font.color.tertiary};
  cursor: pointer;
  display: flex;
  height: 32px;
  justify-content: center;
  padding: 0;
  width: 32px;

  &:disabled {
    cursor: default;
    opacity: 0.4;
  }

  &:hover:not(:disabled) {
    opacity: 0.85;
  }
`;

const StyledHint = styled.span`
  color: ${themeCssVariables.font.color.light};
  font-size: ${themeCssVariables.font.size.xs};
`;

// "Respondendo a ..." em cima da caixa de texto
const StyledReplyBar = styled.div`
  align-items: center;
  background: ${themeCssVariables.background.transparent.lighter};
  border-left: 3px solid ${themeCssVariables.color.blue};
  border-radius: ${themeCssVariables.border.radius.sm};
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[1]} ${themeCssVariables.spacing[2]};
`;

const StyledReplyContent = styled.div`
  display: flex;
  flex: 1;
  flex-direction: column;
  min-width: 0;
`;

const StyledReplyAuthor = styled.span`
  color: ${themeCssVariables.color.blue};
  font-size: ${themeCssVariables.font.size.xs};
  font-weight: ${themeCssVariables.font.weight.medium};
`;

const StyledReplyText = styled.span`
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.sm};
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

export type PrecaturChatComposerReplyTarget = {
  messageId: string;
  authorName: string;
  text: string;
};

type PrecaturChatComposerProps = {
  workspaceMembers: PartialWorkspaceMember[];
  isSending: boolean;
  onSend: (
    input: Omit<SendPrecaturChatMessageInput, 'attachmentIds'> & {
      files: File[];
    },
  ) => Promise<boolean>;
  replyTarget?: PrecaturChatComposerReplyTarget | null;
  onCancelReply?: () => void;
  // Conversa direta: sem anexo (o anexo do Twenty é visível para todos)
  canAttach?: boolean;
  placeholder?: string;
  // Área onde soltar arquivo arrastado anexa à mensagem (a conversa inteira).
  // Sem ela, vale só a caixa de texto.
  dropTargetRef?: RefObject<HTMLElement | null>;
};

export const PrecaturChatComposer = ({
  workspaceMembers,
  isSending,
  onSend,
  replyTarget,
  onCancelReply,
  canAttach = true,
  placeholder = 'Digite @ para mencionar uma pessoa',
  dropTargetRef,
}: PrecaturChatComposerProps) => {
  const [text, setText] = useState('');
  const [pendingFiles, setPendingFiles] = useState<File[]>([]);
  const [isDragActive, setIsDragActive] = useState(false);
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const { enqueueInfoSnackBar } = useSnackBar();

  const addPendingFiles = useCallback((files: File[]) => {
    if (files.length > 0) {
      setPendingFiles((previousFiles) => [...previousFiles, ...files]);
    }
  }, []);

  // Arrastar arquivo para a conversa anexa à mensagem (igual ao clipe). Sem o
  // tratamento, o navegador abria o arquivo no lugar do CRM. O contador evita
  // piscar ao passar por cima das mensagens (cada uma dispara enter/leave).
  useEffect(() => {
    const dropTarget = dropTargetRef?.current ?? boxRef.current;

    if (!isDefined(dropTarget)) {
      return;
    }

    let dragDepth = 0;

    const resetDrag = () => {
      dragDepth = 0;
      setIsDragActive(false);
    };

    // Se o elemento que recebeu o "dragenter" some no meio do arraste (mensagem
    // nova chegando, carregamento), o "dragleave" dele não vem: soltar em
    // qualquer lugar, cancelar ou sair da janela zera o destaque
    const handleWindowDragLeave = (event: DragEvent) => {
      if (event.relatedTarget === null) {
        resetDrag();
      }
    };

    const handleDragEnter = (event: DragEvent) => {
      if (!isPrecaturChatFileDrag(event.dataTransfer)) {
        return;
      }

      event.preventDefault();
      dragDepth += 1;
      setIsDragActive(canAttach);
    };

    const handleDragOver = (event: DragEvent) => {
      if (!isPrecaturChatFileDrag(event.dataTransfer)) {
        return;
      }

      event.preventDefault();

      // "copy" também sem anexo: com "none" o navegador cancela o soltar e o
      // aviso da conversa direta nunca apareceria
      if (isDefined(event.dataTransfer)) {
        event.dataTransfer.dropEffect = 'copy';
      }
    };

    const handleDragLeave = (event: DragEvent) => {
      if (!isPrecaturChatFileDrag(event.dataTransfer)) {
        return;
      }

      dragDepth = Math.max(0, dragDepth - 1);

      if (dragDepth === 0) {
        setIsDragActive(false);
      }
    };

    const handleDrop = (event: DragEvent) => {
      if (!isPrecaturChatFileDrag(event.dataTransfer)) {
        return;
      }

      resetDrag();

      const files = getPrecaturChatTransferFiles(event.dataTransfer, {
        source: 'drop',
      });

      // Imagem arrastada de dentro da própria página (sem arquivo de verdade):
      // fica o comportamento normal do navegador
      if (files.length === 0) {
        return;
      }

      event.preventDefault();
      event.stopPropagation();

      if (!canAttach) {
        enqueueInfoSnackBar({
          message: 'A conversa direta não aceita anexos.',
        });

        return;
      }

      addPendingFiles(files);
      textAreaRef.current?.focus();
    };

    dropTarget.addEventListener('dragenter', handleDragEnter);
    dropTarget.addEventListener('dragover', handleDragOver);
    dropTarget.addEventListener('dragleave', handleDragLeave);
    dropTarget.addEventListener('drop', handleDrop);
    window.addEventListener('drop', resetDrag);
    window.addEventListener('dragend', resetDrag);
    window.addEventListener('dragleave', handleWindowDragLeave);

    return () => {
      dropTarget.removeEventListener('dragenter', handleDragEnter);
      dropTarget.removeEventListener('dragover', handleDragOver);
      dropTarget.removeEventListener('dragleave', handleDragLeave);
      dropTarget.removeEventListener('drop', handleDrop);
      window.removeEventListener('drop', resetDrag);
      window.removeEventListener('dragend', resetDrag);
      window.removeEventListener('dragleave', handleWindowDragLeave);
    };
  }, [addPendingFiles, canAttach, dropTargetRef, enqueueInfoSnackBar]);

  // Ctrl+V de print (ou de arquivo copiado) anexa; com texto junto, cola só o
  // texto (regra em shouldPastePrecaturChatFiles)
  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (!canAttach) {
      return;
    }

    const files = getPrecaturChatTransferFiles(event.clipboardData, {
      source: 'paste',
      startIndex: pendingFiles.length,
    });

    if (
      !shouldPastePrecaturChatFiles({
        text: event.clipboardData.getData('text/plain'),
        files,
      })
    ) {
      return;
    }

    event.preventDefault();
    addPendingFiles(files);
  };

  // Clicar em "Responder" leva o cursor para a caixa de texto
  useEffect(() => {
    if (isDefined(replyTarget)) {
      textAreaRef.current?.focus();
    }
  }, [replyTarget]);

  const { handleFocus, releaseFocus } = usePrecaturTextFieldFocus({
    componentType: FocusComponentType.TEXT_AREA,
    fieldRef: textAreaRef,
  });

  // Enviando, a caixa fica desabilitada e perde o foco sem disparar blur
  useEffect(() => {
    if (isSending) {
      releaseFocus();
    }
  }, [isSending, releaseFocus]);

  const {
    mentionOptions,
    highlightedMention,
    highlightedIndex,
    isMentionMenuOpen,
    updateMentionQuery,
    closeMentionMenu,
    moveHighlight,
    applyMention,
  } = usePrecaturChatMentions(workspaceMembers);

  const canSend =
    !isSending && (text.trim().length > 0 || pendingFiles.length > 0);

  const resizeTextArea = () => {
    const textArea = textAreaRef.current;

    if (isDefined(textArea)) {
      textArea.style.height = 'auto';
      textArea.style.height = `${textArea.scrollHeight}px`;
    }
  };

  const handleChange = (event: ChangeEvent<HTMLTextAreaElement>) => {
    setText(event.target.value);
    updateMentionQuery(
      event.target.value,
      event.target.selectionStart ?? event.target.value.length,
    );
    resizeTextArea();
  };

  const handleSelectMention = (workspaceMember: PartialWorkspaceMember) => {
    const textArea = textAreaRef.current;
    const caretPosition = textArea?.selectionStart ?? text.length;
    const next = applyMention(text, caretPosition, workspaceMember);

    setText(next.text);

    requestAnimationFrame(() => {
      textArea?.focus();
      textArea?.setSelectionRange(next.caretPosition, next.caretPosition);
      resizeTextArea();
    });
  };

  const handleSend = async () => {
    if (!canSend) {
      return;
    }

    const body = text.trim();
    // Arquivo solto durante o envio fica para a próxima mensagem
    const sentFiles = pendingFiles;
    const wasSent = await onSend({
      body,
      mentionedWorkspaceMemberIds: getPrecaturChatMentionedMemberIds(
        body,
        workspaceMembers,
      ),
      files: sentFiles,
      replyToMessageId: replyTarget?.messageId,
    });

    if (wasSent) {
      setText('');
      setPendingFiles((currentFiles) =>
        currentFiles.filter((file) => !sentFiles.includes(file)),
      );
      closeMentionMenu();
      onCancelReply?.();
      requestAnimationFrame(resizeTextArea);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (isMentionMenuOpen) {
      if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
        event.preventDefault();
        moveHighlight(event.key === 'ArrowDown' ? 1 : -1);
        return;
      }
      if (
        (event.key === 'Enter' || event.key === 'Tab') &&
        isDefined(highlightedMention)
      ) {
        event.preventDefault();
        handleSelectMention(highlightedMention);
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMentionMenu();
        return;
      }
    }

    if (event.key === 'Escape' && isDefined(replyTarget)) {
      event.preventDefault();
      event.stopPropagation();
      onCancelReply?.();
      return;
    }

    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      void handleSend();
    }
  };

  const handleFilesSelected = (event: ChangeEvent<HTMLInputElement>) => {
    addPendingFiles(Array.from(event.target.files ?? []));
    event.target.value = '';
  };

  return (
    <StyledContainer>
      <StyledBox ref={boxRef} isDragActive={isDragActive}>
        {isDragActive && (
          <StyledDropHint>
            Solte o arquivo para anexar à mensagem
          </StyledDropHint>
        )}
        {isMentionMenuOpen && (
          <PrecaturChatMentionMenu
            options={mentionOptions}
            highlightedIndex={highlightedIndex}
            onSelect={handleSelectMention}
          />
        )}
        {isDefined(replyTarget) && (
          <StyledReplyBar>
            <IconArrowBackUp size={14} />
            <StyledReplyContent>
              <StyledReplyAuthor>
                Respondendo a {replyTarget.authorName}
              </StyledReplyAuthor>
              <StyledReplyText>{replyTarget.text}</StyledReplyText>
            </StyledReplyContent>
            <StyledIconButton
              type="button"
              title="Cancelar resposta"
              aria-label="Cancelar resposta"
              onClick={onCancelReply}
            >
              <IconX size={14} />
            </StyledIconButton>
          </StyledReplyBar>
        )}
        {pendingFiles.length > 0 && (
          <StyledPendingFiles>
            {pendingFiles.map((file, index) => (
              <PrecaturChatPendingFileChip
                key={`${file.name}-${file.lastModified}-${index}`}
                file={file}
                onRemove={() =>
                  setPendingFiles((previousFiles) =>
                    previousFiles.filter((_, fileIndex) => fileIndex !== index),
                  )
                }
              />
            ))}
          </StyledPendingFiles>
        )}
        <StyledTextArea
          ref={textAreaRef}
          rows={1}
          value={text}
          placeholder={placeholder}
          onChange={handleChange}
          onKeyDown={handleKeyDown}
          onPaste={handlePaste}
          onFocus={handleFocus}
          onBlur={() => {
            closeMentionMenu();
            releaseFocus();
          }}
          disabled={isSending}
        />
        <StyledToolbar>
          {canAttach ? (
            <StyledIconButton
              type="button"
              title="Anexar arquivo"
              onClick={() => fileInputRef.current?.click()}
              disabled={isSending}
            >
              <IconPaperclip size={18} />
            </StyledIconButton>
          ) : (
            <span />
          )}
          <input
            ref={fileInputRef}
            type="file"
            aria-label="Anexar arquivo ao chat"
            multiple
            hidden
            onChange={handleFilesSelected}
          />
          <StyledHint>Enter envia · Shift+Enter quebra linha</StyledHint>
          <StyledIconButton
            type="button"
            title="Enviar"
            isPrimary
            onClick={() => void handleSend()}
            disabled={!canSend}
          >
            <IconSend size={16} />
          </StyledIconButton>
        </StyledToolbar>
      </StyledBox>
    </StyledContainer>
  );
};
