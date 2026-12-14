import { isUnlistedViewOfAnotherUser } from '@/views/utils/isUnlistedViewOfAnotherUser';
import { ViewVisibility } from '~/generated-metadata/graphql';

const ME = 'user-workspace-me';
const COLLEAGUE = 'user-workspace-colleague';

describe('isUnlistedViewOfAnotherUser', () => {
  it('hides a personal view created by a colleague', () => {
    expect(
      isUnlistedViewOfAnotherUser({
        view: {
          visibility: ViewVisibility.UNLISTED,
          createdByUserWorkspaceId: COLLEAGUE,
        },
        currentUserWorkspaceId: ME,
      }),
    ).toBe(true);
  });

  it('keeps my own personal view', () => {
    expect(
      isUnlistedViewOfAnotherUser({
        view: {
          visibility: ViewVisibility.UNLISTED,
          createdByUserWorkspaceId: ME,
        },
        currentUserWorkspaceId: ME,
      }),
    ).toBe(false);
  });

  it('keeps workspace views whoever created them', () => {
    expect(
      isUnlistedViewOfAnotherUser({
        view: {
          visibility: ViewVisibility.WORKSPACE,
          createdByUserWorkspaceId: COLLEAGUE,
        },
        currentUserWorkspaceId: ME,
      }),
    ).toBe(false);
  });

  it('hides a personal view whose owner was removed', () => {
    expect(
      isUnlistedViewOfAnotherUser({
        view: {
          visibility: ViewVisibility.UNLISTED,
          createdByUserWorkspaceId: null,
        },
        currentUserWorkspaceId: ME,
      }),
    ).toBe(true);
  });

  it('does not hide anything while the current user is unknown', () => {
    expect(
      isUnlistedViewOfAnotherUser({
        view: {
          visibility: ViewVisibility.UNLISTED,
          createdByUserWorkspaceId: COLLEAGUE,
        },
        currentUserWorkspaceId: undefined,
      }),
    ).toBe(false);
  });
});
