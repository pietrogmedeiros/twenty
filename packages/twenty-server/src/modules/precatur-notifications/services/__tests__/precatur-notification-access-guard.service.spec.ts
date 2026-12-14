import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { PrecaturNotificationAccessGuardService } from 'src/modules/precatur-notifications/services/precatur-notification-access-guard.service';

const ME = 'member-me';

const userContext = {
  type: 'user',
  workspace: { id: 'workspace-id' },
  workspaceMemberId: ME,
  workspaceMember: { id: ME, name: { firstName: 'Eu', lastName: '' } },
} as unknown as WorkspaceAuthContext;

const apiKeyContext = {
  type: 'apiKey',
  workspace: { id: 'workspace-id' },
} as unknown as WorkspaceAuthContext;

const buildGuard = (notification: Record<string, unknown> | null) => {
  const findOne = jest.fn().mockResolvedValue(notification);
  const ormManager = {
    executeInWorkspaceContext: (callback: () => unknown) => callback(),
    getRepository: jest.fn().mockResolvedValue({ findOne }),
  } as unknown as GlobalWorkspaceOrmManager;

  return new PrecaturNotificationAccessGuardService(ormManager);
};

describe('PrecaturNotificationAccessGuardService', () => {
  it('should keep only my notifications in any read', () => {
    const guard = buildGuard(null);
    const empty: { filter?: Record<string, unknown> } = {};
    const filtered: { filter?: Record<string, unknown> } = {
      filter: { lidaEm: { is: 'NULL' } },
    };

    guard.restrictToRecipient(userContext, empty);
    guard.restrictToRecipient(userContext, filtered);

    expect(empty.filter).toEqual({ destinatarioId: { eq: ME } });
    expect(filtered.filter).toEqual({
      and: [{ lidaEm: { is: 'NULL' } }, { destinatarioId: { eq: ME } }],
    });
  });

  it('should leave API keys and the system free', () => {
    const guard = buildGuard(null);
    const payload = { filter: { tipo: { eq: 'MENCAO' } } };

    guard.restrictToRecipient(apiKeyContext, payload);
    guard.refuseCreate(apiKeyContext);

    expect(payload.filter).toEqual({ tipo: { eq: 'MENCAO' } });
  });

  it('should not leave other kinds of access (e.g. workflows) free', () => {
    const applicationContext = {
      type: 'application',
      workspace: { id: 'workspace-id' },
    } as unknown as WorkspaceAuthContext;

    expect(() => buildGuard(null).refuseCreate(applicationContext)).toThrow(
      'created by the server only',
    );
    expect(() =>
      buildGuard(null).restrictToRecipient(applicationContext, {}),
    ).toThrow('require a workspace member');
  });

  it('should refuse a person creating a notification', () => {
    expect(() => buildGuard(null).refuseCreate(userContext)).toThrow(
      'created by the server only',
    );
  });

  it('should only let a person mark as read, with the server time', () => {
    const guard = buildGuard(null);
    const data: Record<string, unknown> = { lidaEm: '2000-01-01T00:00:00Z' };

    guard.prepareUpdateData(userContext, data);

    expect(
      Math.abs(new Date(data.lidaEm as string).getTime() - Date.now()),
    ).toBeLessThan(5000);
    expect(() =>
      guard.prepareUpdateData(userContext, { destinatarioId: 'someone' }),
    ).toThrow('cannot be edited');

    // O Twenty acrescenta "atualizado por" em toda alteração
    expect(() =>
      guard.prepareUpdateData(userContext, {
        lidaEm: '2026-01-01T00:00:00Z',
        updatedBy: { source: 'MANUAL' },
      }),
    ).not.toThrow();

    const unread: Record<string, unknown> = { lidaEm: null };

    guard.prepareUpdateData(userContext, unread);
    expect(unread.lidaEm).toBeNull();
  });

  it("should refuse touching someone else's notification by id", async () => {
    await expect(
      buildGuard({ id: 'n1', destinatarioId: 'someone' }).validateOwnRecord(
        userContext,
        'n1',
        false,
      ),
    ).rejects.toThrow('belongs to someone else');
    await expect(
      buildGuard({ id: 'n1', destinatarioId: ME }).validateOwnRecord(
        userContext,
        'n1',
        false,
      ),
    ).resolves.toBeUndefined();
  });
});
