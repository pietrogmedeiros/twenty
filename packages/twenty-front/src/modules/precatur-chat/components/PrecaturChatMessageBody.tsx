import { splitPrecaturChatMessageBody } from '@/precatur-chat/utils/splitPrecaturChatMessageBody';
import { styled } from '@linaria/react';
import { getSafeUrl } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledBody = styled.div`
  color: ${themeCssVariables.font.color.primary};
  font-size: ${themeCssVariables.font.size.md};
  line-height: ${themeCssVariables.text.lineHeight.lg};
  overflow-wrap: anywhere;
  white-space: pre-wrap;
`;

const StyledMention = styled.span`
  color: ${themeCssVariables.color.blue};
  font-weight: ${themeCssVariables.font.weight.medium};
`;

// Menção clicável: abre a conversa direta com a pessoa
const StyledMentionButton = styled.button`
  background: none;
  border: none;
  cursor: pointer;
  font-family: inherit;
  font-size: inherit;
  font-weight: ${themeCssVariables.font.weight.medium};
  line-height: inherit;
  padding: 0;

  &:hover {
    text-decoration: underline;
  }
`;

const StyledLink = styled.a`
  color: ${themeCssVariables.color.blue};
`;

type PrecaturChatMessageBodyProps = {
  body: string;
  mentionedNames: string[];
  // Cor da pessoa mencionada e clique nela (o nome vem sem o "@")
  getMentionColor?: (name: string) => string | undefined;
  onMentionClick?: (name: string) => void;
  // A própria pessoa não é clicável (não se conversa consigo mesmo)
  isMentionClickable?: (name: string) => boolean;
};

export const PrecaturChatMessageBody = ({
  body,
  mentionedNames,
  getMentionColor,
  onMentionClick,
  isMentionClickable,
}: PrecaturChatMessageBodyProps) => {
  const parts = splitPrecaturChatMessageBody(body, mentionedNames);

  return (
    <StyledBody>
      {parts.map((part, index) => {
        switch (part.type) {
          case 'mention': {
            const name = part.value.replace(/^@/, '');
            const color = getMentionColor?.(name);

            return onMentionClick && (isMentionClickable?.(name) ?? true) ? (
              <StyledMentionButton
                key={index}
                type="button"
                title={`Conversar com ${name}`}
                style={{ color }}
                onClick={() => onMentionClick(name)}
              >
                {part.value}
              </StyledMentionButton>
            ) : (
              <StyledMention key={index} style={{ color }}>
                {part.value}
              </StyledMention>
            );
          }
          case 'link':
            return (
              <StyledLink
                key={index}
                href={getSafeUrl(part.value)}
                target="_blank"
                rel="noopener noreferrer"
              >
                {part.value}
              </StyledLink>
            );
          default:
            return <span key={index}>{part.value}</span>;
        }
      })}
    </StyledBody>
  );
};
