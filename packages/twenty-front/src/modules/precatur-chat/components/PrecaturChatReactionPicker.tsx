import { PRECATUR_CHAT_REACTION_EMOJIS } from '@/precatur-chat/constants/PrecaturChatReactionEmojis';
import { type PrecaturChatReactionPickerPlacement } from '@/precatur-chat/utils/getPrecaturChatReactionPickerPlacement';
import { styled } from '@linaria/react';
import { themeCssVariables } from 'twenty-ui/theme-constants';

// Colado na barra de ações (acima, ou abaixo quando não cabe em cima): sem
// vão entre os dois, o mouse vai da barra ao emoji sem sair da mensagem
const StyledPicker = styled.div<{
  placement: PrecaturChatReactionPickerPlacement;
}>`
  background: ${themeCssVariables.background.primary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.pill};
  bottom: ${({ placement }) => (placement === 'above' ? '100%' : 'auto')};
  box-shadow: ${themeCssVariables.boxShadow.light};
  display: flex;
  gap: 2px;
  padding: 2px ${themeCssVariables.spacing[1]};
  position: absolute;
  right: 0;
  top: ${({ placement }) => (placement === 'above' ? 'auto' : '100%')};
  z-index: 2;
`;

const StyledEmojiButton = styled.button`
  align-items: center;
  background: none;
  border: none;
  border-radius: ${themeCssVariables.border.radius.rounded};
  cursor: pointer;
  display: flex;
  font-size: 18px;
  height: 28px;
  justify-content: center;
  padding: 0;
  transition: transform 0.1s ease-in-out;
  width: 28px;

  &:hover {
    background: ${themeCssVariables.background.transparent.light};
    transform: scale(1.15);
  }
`;

type PrecaturChatReactionPickerProps = {
  placement?: PrecaturChatReactionPickerPlacement;
  onSelect: (emoji: string) => void;
  onClose: () => void;
};

export const PrecaturChatReactionPicker = ({
  placement = 'above',
  onSelect,
  onClose,
}: PrecaturChatReactionPickerProps) => (
  <StyledPicker
    placement={placement}
    role="menu"
    aria-label="Escolha uma reação"
    onKeyDown={(event) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        onClose();
      }
    }}
  >
    {PRECATUR_CHAT_REACTION_EMOJIS.map(({ emoji, label }) => (
      <StyledEmojiButton
        key={emoji}
        type="button"
        role="menuitem"
        title={label}
        aria-label={label}
        onClick={() => {
          onSelect(emoji);
          onClose();
        }}
      >
        {emoji}
      </StyledEmojiButton>
    ))}
  </StyledPicker>
);
