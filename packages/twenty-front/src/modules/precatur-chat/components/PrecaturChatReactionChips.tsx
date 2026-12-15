import { type PrecaturChatReactionSummary } from '@/precatur-chat/utils/getPrecaturChatReactionSummaries';
import { styled } from '@linaria/react';
import { isDefined } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledChips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledChip = styled.button<{ isMine: boolean }>`
  align-items: center;
  background: ${({ isMine }) =>
    isMine
      ? themeCssVariables.accent.quaternary
      : themeCssVariables.background.transparent.lighter};
  border: 1px solid
    ${({ isMine }) =>
      isMine
        ? themeCssVariables.color.blue
        : themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.pill};
  color: ${themeCssVariables.font.color.secondary};
  cursor: pointer;
  display: inline-flex;
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.xs};
  gap: 4px;
  line-height: 1;
  padding: 3px ${themeCssVariables.spacing[2]};

  &:disabled {
    cursor: default;
  }

  &:hover:not(:disabled) {
    background: ${themeCssVariables.background.transparent.light};
  }
`;

const StyledEmoji = styled.span`
  font-size: ${themeCssVariables.font.size.sm};
`;

type PrecaturChatReactionChipsProps = {
  summaries: PrecaturChatReactionSummary[];
  // Sem a função: só mostra (ex.: workspace sem a mutation)
  onToggle?: (emoji: string) => void;
};

// "👍 2" embaixo da mensagem; clicar liga/desliga a minha reação
export const PrecaturChatReactionChips = ({
  summaries,
  onToggle,
}: PrecaturChatReactionChipsProps) => {
  if (summaries.length === 0) {
    return null;
  }

  return (
    <StyledChips>
      {summaries.map((summary) => (
        <StyledChip
          key={summary.emoji}
          type="button"
          isMine={summary.isMine}
          title={summary.names.join(', ')}
          aria-label={`${summary.emoji} ${summary.count}: ${summary.names.join(', ')}`}
          aria-pressed={summary.isMine}
          disabled={!isDefined(onToggle)}
          onClick={() => onToggle?.(summary.emoji)}
        >
          <StyledEmoji>{summary.emoji}</StyledEmoji>
          {summary.count}
        </StyledChip>
      ))}
    </StyledChips>
  );
};
