import { styled } from '@linaria/react';

import { useLayoutRenderingContext } from '@/ui/layout/contexts/LayoutRenderingContext';
import { t } from '@lingui/core/macro';
import {
  AnimatedPlaceholder,
  AnimatedPlaceholderEmptyContainer,
  AnimatedPlaceholderEmptySubTitle,
  AnimatedPlaceholderEmptyTextContainer,
  AnimatedPlaceholderEmptyTitle,
} from 'twenty-ui/feedback';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledSidePanelPlaceholderWrapper = styled.div`
  > * {
    height: auto;
    padding-top: ${themeCssVariables.spacing[8]};
  }
`;

// "Nenhuma atividade ainda": usado quando não veio nenhum evento e também quando
// todos os eventos carregados foram escondidos pelo filtro do Histórico.
export const TimelineEmptyPlaceholder = () => {
  const { isInSidePanel } = useLayoutRenderingContext();

  const placeholderContent = (
    <AnimatedPlaceholderEmptyContainer>
      <AnimatedPlaceholder type="emptyTimeline" />
      <AnimatedPlaceholderEmptyTextContainer>
        <AnimatedPlaceholderEmptyTitle>
          {t`No activity yet`}
        </AnimatedPlaceholderEmptyTitle>
        <AnimatedPlaceholderEmptySubTitle>
          {t`There is no activity associated with this record.`}
        </AnimatedPlaceholderEmptySubTitle>
      </AnimatedPlaceholderEmptyTextContainer>
    </AnimatedPlaceholderEmptyContainer>
  );

  return isInSidePanel ? (
    <StyledSidePanelPlaceholderWrapper>
      {placeholderContent}
    </StyledSidePanelPlaceholderWrapper>
  ) : (
    placeholderContent
  );
};
