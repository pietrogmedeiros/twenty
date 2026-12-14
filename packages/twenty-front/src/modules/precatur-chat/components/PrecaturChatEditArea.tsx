import { usePrecaturTextFieldFocus } from '@/precatur-chat/hooks/usePrecaturTextFieldFocus';
import { FocusComponentType } from '@/ui/utilities/focus/types/FocusComponentType';
import { styled } from '@linaria/react';
import {
  type ChangeEvent,
  type KeyboardEvent,
  useEffect,
  useRef,
} from 'react';
import { themeCssVariables } from 'twenty-ui/theme-constants';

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

type PrecaturChatEditAreaProps = {
  value: string;
  disabled: boolean;
  onChange: (event: ChangeEvent<HTMLTextAreaElement>) => void;
  onKeyDown: (event: KeyboardEvent<HTMLTextAreaElement>) => void;
};

// Caixa de edição da mensagem. É um componente próprio para que, ao sumir
// (salvou ou cancelou), os atalhos globais do Twenty voltem a valer.
export const PrecaturChatEditArea = ({
  value,
  disabled,
  onChange,
  onKeyDown,
}: PrecaturChatEditAreaProps) => {
  const textAreaRef = useRef<HTMLTextAreaElement>(null);
  const { handleFocus, releaseFocus } = usePrecaturTextFieldFocus(
    FocusComponentType.TEXT_AREA,
  );

  // Foco depois de montar (não autoFocus): só assim o onFocus desliga os atalhos
  useEffect(() => {
    textAreaRef.current?.focus();
  }, []);

  return (
    <StyledEditArea
      ref={textAreaRef}
      value={value}
      disabled={disabled}
      onChange={onChange}
      onKeyDown={onKeyDown}
      onFocus={handleFocus}
      onBlur={releaseFocus}
    />
  );
};
