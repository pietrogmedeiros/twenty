import { styled } from '@linaria/react';

import { themeCssVariables } from 'twenty-ui/theme-constants';

// Valor de um campo no Histórico, em "pílula" (como as etapas do Bitrix):
// [Pré-análise finalizada] → [Due]. O texto quebra de linha, nunca é cortado.
export const StyledEventDiffChip = styled.span`
  background: ${themeCssVariables.background.tertiary};
  border-radius: ${themeCssVariables.border.radius.pill};
  color: ${themeCssVariables.font.color.primary};
  min-width: 0;
  overflow-wrap: anywhere;
  padding: 2px ${themeCssVariables.spacing[2]};
  white-space: normal;
`;

export const StyledEventDiffEmptyChip = styled.span`
  background: ${themeCssVariables.background.tertiary};
  border-radius: ${themeCssVariables.border.radius.pill};
  color: ${themeCssVariables.font.color.tertiary};
  padding: 2px ${themeCssVariables.spacing[2]};
  white-space: nowrap;
`;
