import { styled } from '@linaria/react';
import { IconArrowBackUp } from 'twenty-ui/icon';

const StyledMirrored = styled.span`
  display: inline-flex;
  transform: scaleX(-1);
`;

// Seta de encaminhar: a de responder espelhada (o twenty-ui não exporta a
// IconArrowForwardUp)
export const PrecaturChatForwardIcon = ({ size }: { size: number }) => (
  <StyledMirrored aria-hidden>
    <IconArrowBackUp size={size} />
  </StyledMirrored>
);
