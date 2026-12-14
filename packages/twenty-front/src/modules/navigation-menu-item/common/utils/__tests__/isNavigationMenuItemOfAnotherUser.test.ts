import { isNavigationMenuItemOfAnotherUser } from '@/navigation-menu-item/common/utils/isNavigationMenuItemOfAnotherUser';

const ME = 'user-workspace-me';
const COLLEAGUE = 'user-workspace-colleague';

describe('isNavigationMenuItemOfAnotherUser', () => {
  it("hides a colleague's favorite", () => {
    expect(
      isNavigationMenuItemOfAnotherUser({
        item: { userWorkspaceId: COLLEAGUE },
        currentUserWorkspaceId: ME,
      }),
    ).toBe(true);
  });

  it('keeps my own favorite', () => {
    expect(
      isNavigationMenuItemOfAnotherUser({
        item: { userWorkspaceId: ME },
        currentUserWorkspaceId: ME,
      }),
    ).toBe(false);
  });

  it('keeps workspace items (no owner)', () => {
    expect(
      isNavigationMenuItemOfAnotherUser({
        item: { userWorkspaceId: null },
        currentUserWorkspaceId: ME,
      }),
    ).toBe(false);
  });

  it('does not hide anything while the current user is unknown', () => {
    expect(
      isNavigationMenuItemOfAnotherUser({
        item: { userWorkspaceId: COLLEAGUE },
        currentUserWorkspaceId: undefined,
      }),
    ).toBe(false);
  });
});
