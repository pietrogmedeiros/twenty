import { useObjectMetadataItems } from '@/object-metadata/hooks/useObjectMetadataItems';
import { useForwardPrecaturChatMessage } from '@/precatur-chat/hooks/useForwardPrecaturChatMessage';
import { usePrecaturChatInbox } from '@/precatur-chat/hooks/usePrecaturChatInbox';
import { usePrecaturTextFieldFocus } from '@/precatur-chat/hooks/usePrecaturTextFieldFocus';
import { type PrecaturChatInboxThread } from '@/precatur-chat/types/PrecaturChatInboxThread';
import { type PrecaturChatMessage } from '@/precatur-chat/types/PrecaturChatMessage';
import { normalizePrecaturChatSearchText } from '@/precatur-chat/utils/normalizePrecaturChatSearchText';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { PrecaturChatForwardIcon } from '@/precatur-chat/components/PrecaturChatForwardIcon';
import { styled } from '@linaria/react';
import { useEffect, useRef, useState } from 'react';
import { IconSearch, IconX, useIcons } from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledOverlay = styled.div`
  align-items: flex-start;
  background: ${themeCssVariables.background.overlaySecondary};
  display: flex;
  inset: 0;
  justify-content: center;
  padding-top: ${themeCssVariables.spacing[8]};
  position: absolute;
  z-index: 10;
`;

const StyledPanel = styled.div`
  background: ${themeCssVariables.background.primary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.md};
  box-shadow: ${themeCssVariables.boxShadow.strong};
  display: flex;
  flex-direction: column;
  max-height: 70%;
  max-width: 90%;
  width: 420px;
`;

const StyledHeader = styled.div`
  align-items: center;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  color: ${themeCssVariables.font.color.primary};
  display: flex;
  font-size: ${themeCssVariables.font.size.md};
  font-weight: ${themeCssVariables.font.weight.semiBold};
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
  padding: ${themeCssVariables.spacing[3]};
`;

const StyledTitle = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
`;

const StyledSearch = styled.label`
  align-items: center;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
`;

const StyledSearchInput = styled.input`
  background: none;
  border: none;
  color: ${themeCssVariables.font.color.primary};
  flex: 1;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.md};
  outline: none;
`;

const StyledList = styled.div`
  overflow-y: auto;
`;

const StyledItem = styled.button`
  align-items: center;
  background: none;
  border: none;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  color: ${themeCssVariables.font.color.primary};
  cursor: pointer;
  display: flex;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.md};
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
  text-align: left;
  width: 100%;

  &:hover:not(:disabled) {
    background: ${themeCssVariables.background.transparent.lighter};
  }

  &:disabled {
    cursor: default;
    opacity: 0.5;
  }
`;

const StyledItemLabel = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

const StyledEmpty = styled.div`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
  padding: ${themeCssVariables.spacing[4]};
  text-align: center;
`;

const StyledCloseButton = styled.button`
  background: none;
  border: none;
  color: ${themeCssVariables.font.color.tertiary};
  cursor: pointer;
  display: flex;
  padding: 0;
`;

type PrecaturChatForwardPickerProps = {
  message: PrecaturChatMessage;
  currentThreadKey: string;
  onClose: () => void;
};

// Escolher para qual conversa encaminhar (as conversas recentes, como no
// Bitrix). Para uma conversa que ainda não tem mensagem, abra o registro e
// escreva nele primeiro.
export const PrecaturChatForwardPicker = ({
  message,
  currentThreadKey,
  onClose,
}: PrecaturChatForwardPickerProps) => {
  const { threads } = usePrecaturChatInbox({
    queryId: 'precatur-chat-forward-picker',
  });
  const { objectMetadataItems } = useObjectMetadataItems();
  const { getIcon } = useIcons();
  const { forwardPrecaturChatMessage } = useForwardPrecaturChatMessage();
  const { enqueueSuccessSnackBar, enqueueErrorSnackBar } = useSnackBar();
  const [searchText, setSearchText] = useState('');
  const [isForwarding, setIsForwarding] = useState(false);
  const searchFocus = usePrecaturTextFieldFocus();
  const searchInputRef = useRef<HTMLInputElement>(null);

  // Foco depois de montar (não autoFocus): só assim o onFocus desliga os atalhos
  useEffect(() => {
    searchInputRef.current?.focus();
  }, []);

  const visibleThreads = threads.filter(
    (thread) =>
      thread.key !== currentThreadKey &&
      normalizePrecaturChatSearchText(thread.targetRecordLabel).includes(
        normalizePrecaturChatSearchText(searchText),
      ),
  );

  const handleForward = async (thread: PrecaturChatInboxThread) => {
    setIsForwarding(true);

    try {
      await forwardPrecaturChatMessage({
        message,
        destination: {
          targetObjectNameSingular: thread.targetObjectNameSingular,
          targetRecordId: thread.targetRecordId,
          targetRecordLabel: thread.targetRecordLabel,
        },
      });
      enqueueSuccessSnackBar({
        message: `Mensagem encaminhada para ${thread.targetRecordLabel}`,
      });
      onClose();
    } catch (error) {
      enqueueErrorSnackBar({
        message:
          error instanceof Error
            ? `Não foi possível encaminhar: ${error.message}`
            : 'Não foi possível encaminhar a mensagem',
      });
    } finally {
      setIsForwarding(false);
    }
  };

  // Escape fecha de qualquer lugar (não só com o foco dentro da janela)
  useEffect(() => {
    const handleKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose();
      }
    };

    document.addEventListener('keydown', handleKeyDown, true);

    return () => document.removeEventListener('keydown', handleKeyDown, true);
  }, [onClose]);

  return (
    <StyledOverlay onClick={onClose}>
      <StyledPanel
        role="dialog"
        aria-label="Encaminhar mensagem"
        onClick={(event) => event.stopPropagation()}
      >
        <StyledHeader>
          <StyledTitle>
            <PrecaturChatForwardIcon size={16} />
            Encaminhar para
          </StyledTitle>
          <StyledCloseButton
            type="button"
            aria-label="Fechar"
            onClick={onClose}
          >
            <IconX size={16} />
          </StyledCloseButton>
        </StyledHeader>
        <StyledSearch>
          <IconSearch size={16} />
          <StyledSearchInput
            ref={searchInputRef}
            value={searchText}
            placeholder="Buscar conversa"
            onChange={(event) => setSearchText(event.target.value)}
            onFocus={searchFocus.handleFocus}
            onBlur={searchFocus.releaseFocus}
          />
        </StyledSearch>
        <StyledList>
          {visibleThreads.length === 0 ? (
            <StyledEmpty>
              Nenhuma conversa recente encontrada.
              <br />
              Para encaminhar a um card sem conversa, escreva nele primeiro.
            </StyledEmpty>
          ) : (
            visibleThreads.map((thread) => {
              const objectMetadataItem = objectMetadataItems.find(
                (item) => item.nameSingular === thread.targetObjectNameSingular,
              );
              const ObjectIcon = getIcon(objectMetadataItem?.icon);

              return (
                <StyledItem
                  key={thread.key}
                  type="button"
                  disabled={isForwarding}
                  onClick={() => void handleForward(thread)}
                >
                  <ObjectIcon size={16} />
                  <StyledItemLabel>
                    {objectMetadataItem?.labelSingular ?? 'Registro'}:{' '}
                    {thread.targetRecordLabel}
                  </StyledItemLabel>
                </StyledItem>
              );
            })
          )}
        </StyledList>
      </StyledPanel>
    </StyledOverlay>
  );
};
