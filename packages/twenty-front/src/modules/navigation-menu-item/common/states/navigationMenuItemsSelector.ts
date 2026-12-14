import { currentWorkspaceMemberState } from '@/auth/states/currentWorkspaceMemberState';
import { metadataStoreState } from '@/metadata-store/states/metadataStoreState';
import { isNavigationMenuItemOfAnotherUser } from '@/navigation-menu-item/common/utils/isNavigationMenuItemOfAnotherUser';
import { createAtomSelector } from '@/ui/utilities/state/jotai/utils/createAtomSelector';
import { type NavigationMenuItem } from '~/generated-metadata/graphql';

export const navigationMenuItemsSelector = createAtomSelector<
  NavigationMenuItem[]
>({
  key: 'navigationMenuItemsSelector',
  get: ({ get }) => {
    const entry = get(metadataStoreState, 'navigationMenuItems');
    const items = entry.current as unknown as NavigationMenuItem[];
    const currentUserWorkspaceId = get(
      currentWorkspaceMemberState,
    )?.userWorkspaceId;

    return items.filter(
      (item) =>
        !isNavigationMenuItemOfAnotherUser({ item, currentUserWorkspaceId }),
    );
  },
});
