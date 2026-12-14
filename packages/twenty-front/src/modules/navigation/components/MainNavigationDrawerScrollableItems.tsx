import { NavigationDrawerOpenedSection } from '@/navigation-menu-item/display/sections/components/NavigationDrawerOpenedSection';
import { PrecaturChatNavigationItem } from '@/precatur-chat/components/PrecaturChatNavigationItem';
import { PrecaturMyTasksNavigationItem } from '@/precatur-notifications/components/PrecaturMyTasksNavigationItem';
import { PrecaturNotificationNavigationItem } from '@/precatur-notifications/components/PrecaturNotificationNavigationItem';
import { NavigationDrawerWorkspaceSectionSkeletonLoader } from '@/object-metadata/components/NavigationDrawerWorkspaceSectionSkeletonLoader';

import { styled } from '@linaria/react';
import { lazy, Suspense } from 'react';

import { themeCssVariables } from 'twenty-ui/theme-constants';

const FavoritesSectionDispatcher = lazy(() =>
  import('@/navigation-menu-item/display/sections/favorites/components/FavoritesSectionDispatcher').then(
    (module) => ({
      default: module.FavoritesSectionDispatcher,
    }),
  ),
);

const WorkspaceSectionDispatcher = lazy(() =>
  import('@/navigation-menu-item/display/sections/workspace/components/WorkspaceSectionDispatcher').then(
    (module) => ({
      default: module.WorkspaceSectionDispatcher,
    }),
  ),
);

const StyledScrollableItemsContainer = styled.div`
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[3]};
`;

// Precatur: sino, bate-papos e minhas tarefas juntos no topo do menu
const StyledPrecaturItems = styled.div`
  display: flex;
  flex-direction: column;
`;

export const MainNavigationDrawerScrollableItems = () => {
  return (
    <StyledScrollableItemsContainer>
      <StyledPrecaturItems>
        <PrecaturNotificationNavigationItem />
        <PrecaturChatNavigationItem />
        <PrecaturMyTasksNavigationItem />
      </StyledPrecaturItems>
      <NavigationDrawerOpenedSection />
      <Suspense fallback={<NavigationDrawerWorkspaceSectionSkeletonLoader />}>
        <FavoritesSectionDispatcher />
        <WorkspaceSectionDispatcher />
      </Suspense>
    </StyledScrollableItemsContainer>
  );
};
