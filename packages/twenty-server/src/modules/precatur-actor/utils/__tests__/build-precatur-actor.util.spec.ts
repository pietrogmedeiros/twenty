import {
  buildPrecaturActor,
  buildPrecaturActorAuthContext,
  getPrecaturMemberFullName,
} from 'src/modules/precatur-actor/utils/build-precatur-actor.util';

describe('buildPrecaturActorAuthContext', () => {
  it('should carry the member who triggered the automation', () => {
    expect(buildPrecaturActorAuthContext('workspace-id', 'member-id')).toEqual({
      type: 'system',
      workspace: { id: 'workspace-id' },
      workspaceMemberId: 'member-id',
    });
  });

  it('should stay a plain system context when nobody triggered it', () => {
    expect(buildPrecaturActorAuthContext('workspace-id', null)).toEqual({
      type: 'system',
      workspace: { id: 'workspace-id' },
    });
    expect(
      buildPrecaturActorAuthContext('workspace-id', undefined),
    ).not.toHaveProperty('workspaceMemberId');
  });
});

describe('buildPrecaturActor', () => {
  it('should write in the name of the member', () => {
    expect(
      buildPrecaturActor({
        id: 'member-id',
        name: { firstName: 'Vitória', lastName: 'Rossato' },
      }),
    ).toEqual({
      source: 'MANUAL',
      workspaceMemberId: 'member-id',
      name: 'Vitória Rossato',
      context: {},
    });
  });

  it('should fall back to the system, never to the previous author', () => {
    expect(buildPrecaturActor(null)).toEqual({
      source: 'SYSTEM',
      workspaceMemberId: null,
      name: 'Sistema',
      context: {},
    });
  });
});

describe('getPrecaturMemberFullName', () => {
  it('should join first and last name without extra spaces', () => {
    expect(
      getPrecaturMemberFullName({
        id: 'member-id',
        name: { firstName: ' Laís ', lastName: ' ' },
      }),
    ).toBe('Laís');
    expect(getPrecaturMemberFullName({ id: 'member-id' })).toBeUndefined();
  });
});
