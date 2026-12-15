import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { type WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import {
  PermissionsException,
  PermissionsExceptionCode,
} from 'src/engine/metadata-modules/permissions/permissions.exception';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { PrecaturChatReactionService } from 'src/modules/precatur-chat/services/precatur-chat-reaction.service';

const ANA = 'aaaaaaaa-0000-4000-8000-000000000001';
const BRUNO = 'bbbbbbbb-0000-4000-8000-000000000002';
const ROLE_ID = 'role-comercial';

const mockFieldNames = { current: new Set(['body', 'reacoes']) };

jest.mock(
  'src/modules/precatur-chat/utils/get-precatur-object-field-names.util',
  () => ({
    getPrecaturObjectFieldNames: jest.fn(async () => mockFieldNames.current),
  }),
);

jest.mock(
  'src/engine/twenty-orm/storage/orm-workspace-context.storage',
  () => ({
    getWorkspaceContext: () => ({
      authContext: { type: 'user' },
      userWorkspaceRoleMap: {},
      apiKeyRoleMap: {},
    }),
  }),
);

jest.mock(
  'src/engine/twenty-orm/utils/resolve-role-permission-config.util',
  () => ({
    resolveRolePermissionConfig: () => ({ intersectionOf: ['role-comercial'] }),
  }),
);

const userContext = {
  type: 'user',
  workspace: { id: 'workspace-id' },
  workspaceMemberId: ANA,
  userWorkspaceId: 'user-workspace-ana',
  workspaceMember: { id: ANA, name: { firstName: 'Ana', lastName: '' } },
} as unknown as WorkspaceAuthContext;

const apiKeyContext = {
  type: 'apiKey',
  workspace: { id: 'workspace-id' },
} as unknown as WorkspaceAuthContext;

const buildService = ({
  canRead,
  storedReactions = {},
}: {
  canRead: boolean | 'denied';
  storedReactions?: unknown;
}) => {
  // Repositório com as permissões da pessoa (só a leitura de checagem)
  const userRepository = {
    findOne: jest.fn(async () => {
      if (canRead === 'denied') {
        throw new PermissionsException(
          'denied',
          PermissionsExceptionCode.PERMISSION_DENIED,
        );
      }

      return canRead ? { id: 'message-1' } : null;
    }),
  };
  // Repositório de sistema (a gravação)
  const systemRepository = {
    findOne: jest.fn(async () => ({
      id: 'message-1',
      reacoes: storedReactions,
    })),
    update: jest.fn().mockResolvedValue(undefined),
  };
  const getRepository = jest.fn(
    async (_workspaceId: string, _objectName: string, permissions: unknown) =>
      (permissions as { shouldBypassPermissionChecks?: boolean })
        ?.shouldBypassPermissionChecks === true
        ? systemRepository
        : userRepository,
  );
  const executeInWorkspaceContext = jest.fn(
    (callback: () => unknown, _authContext: unknown) => callback(),
  );
  const ormManager = {
    executeInWorkspaceContext,
    getRepository,
    getGlobalWorkspaceDataSource: jest.fn().mockResolvedValue({
      createQueryRunner: () => ({
        connect: jest.fn(),
        release: jest.fn(),
        query: jest.fn(async (sql: string) =>
          sql.includes('pg_try_advisory_lock') ? [{ locked: true }] : [],
        ),
      }),
    }),
  } as unknown as GlobalWorkspaceOrmManager;

  return {
    service: new PrecaturChatReactionService(
      ormManager,
      {} as WorkspaceManyOrAllFlatEntityMapsCacheService,
    ),
    getRepository,
    userRepository,
    systemRepository,
    executeInWorkspaceContext,
  };
};

describe('PrecaturChatReactionService', () => {
  beforeEach(() => {
    mockFieldNames.current = new Set(['body', 'reacoes']);
  });

  it('should toggle the reaction of a person who can read the message', async () => {
    const {
      service,
      getRepository,
      systemRepository,
      executeInWorkspaceContext,
    } = buildService({ canRead: true, storedReactions: { '👍': [BRUNO] } });

    await expect(
      service.toggleReaction({
        authContext: userContext,
        messageId: 'message-1',
        emoji: '👍',
      }),
    ).resolves.toEqual({ '👍': [BRUNO, ANA] });

    // A leitura usa a função da pessoa, no contexto dela
    expect(getRepository).toHaveBeenCalledWith('workspace-id', 'mensagemChat', {
      intersectionOf: [ROLE_ID],
    });
    expect(executeInWorkspaceContext.mock.calls[0][1]).toBe(userContext);
    // A gravação é do sistema e mexe só nas reações
    expect(executeInWorkspaceContext.mock.calls[1][1]).toEqual(
      expect.objectContaining({ type: 'system' }),
    );
    expect(systemRepository.update).toHaveBeenCalledWith(
      { id: 'message-1' },
      { reacoes: { '👍': [BRUNO, ANA] } },
    );
  });

  it('should not let a person react to a message she cannot read', async () => {
    for (const canRead of [false, 'denied'] as const) {
      const { service, systemRepository } = buildService({ canRead });

      await expect(
        service.toggleReaction({
          authContext: userContext,
          messageId: 'message-1',
          emoji: '👍',
        }),
      ).rejects.toThrow('Chat message not found for reaction');
      expect(systemRepository.update).not.toHaveBeenCalled();
    }
  });

  it('should refuse an emoji outside the list', async () => {
    const { service, systemRepository } = buildService({ canRead: true });

    await expect(
      service.toggleReaction({
        authContext: userContext,
        messageId: 'message-1',
        emoji: '<script>',
      }),
    ).rejects.toThrow('Chat reaction emoji not allowed');
    expect(systemRepository.update).not.toHaveBeenCalled();
  });

  it('should refuse access without a logged person', async () => {
    const { service } = buildService({ canRead: true });

    await expect(
      service.toggleReaction({
        authContext: apiKeyContext,
        messageId: 'message-1',
        emoji: '👍',
      }),
    ).rejects.toThrow('Chat reactions require a logged-in person');
  });

  it('should refuse while the workspace has no reactions field', async () => {
    mockFieldNames.current = new Set(['body']);
    const { service } = buildService({ canRead: true });

    await expect(
      service.toggleReaction({
        authContext: userContext,
        messageId: 'message-1',
        emoji: '👍',
      }),
    ).rejects.toThrow('Chat reactions field not found in workspace');
  });
});
