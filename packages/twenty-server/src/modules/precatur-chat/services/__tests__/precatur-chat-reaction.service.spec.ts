import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { type ThrottlerService } from 'src/engine/core-modules/throttler/throttler.service';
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
const WORKSPACE_ID = '0e3f7a52-0000-4000-8000-0000000000aa';

const mockFieldNames = { current: new Set(['body', 'reacoes']) };

jest.mock(
  'src/modules/precatur-chat/utils/get-precatur-object-metadata-context.util',
  () => ({
    getPrecaturObjectMetadataContext: jest.fn(async () => ({
      flatObjectMetadata: {
        nameSingular: 'mensagemChat',
        applicationUniversalIdentifier: 'custom-application',
      },
      flatFieldMetadataMaps: {},
      fieldNames: mockFieldNames.current,
    })),
  }),
);

// O formato do evento é o do ORM; aqui só interessa o que entra nele
jest.mock(
  'src/engine/twenty-orm/utils/format-twenty-orm-event-to-database-batch-event.util',
  () => ({
    formatTwentyOrmEventToDatabaseBatchEvent: (input: unknown) => input,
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
  workspace: { id: WORKSPACE_ID },
  workspaceMemberId: ANA.toUpperCase(),
  userWorkspaceId: 'user-workspace-ana',
  workspaceMember: { id: ANA, name: { firstName: 'Ana', lastName: '' } },
} as unknown as WorkspaceAuthContext;

const apiKeyContext = {
  type: 'apiKey',
  workspace: { id: WORKSPACE_ID },
} as unknown as WorkspaceAuthContext;

const buildService = ({
  canRead = true,
  updatedReactions = { '👍': [BRUNO, ANA] } as unknown,
  throttle = jest.fn().mockResolvedValue(1),
  emitError = null as Error | null,
}: {
  canRead?: boolean | 'denied';
  updatedReactions?: unknown;
  throttle?: jest.Mock;
  emitError?: Error | null;
} = {}) => {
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
  // Repositório de sistema (releitura para o evento)
  const systemRepository = {
    findOne: jest.fn(async () => ({
      id: 'message-1',
      body: 'oi',
      reacoes: updatedReactions,
    })),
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
  // UPDATE atômico: devolve a linha gravada (ou nenhuma)
  const query = jest.fn(async () =>
    updatedReactions === null ? [] : [{ reacoes: updatedReactions }],
  );
  const emitDatabaseBatchEvent = jest.fn(() => {
    if (emitError !== null) {
      throw emitError;
    }
  });
  const ormManager = {
    executeInWorkspaceContext,
    getRepository,
    getGlobalWorkspaceDataSource: jest.fn().mockResolvedValue({
      query,
      eventEmitterService: { emitDatabaseBatchEvent },
    }),
  } as unknown as GlobalWorkspaceOrmManager;

  return {
    service: new PrecaturChatReactionService(
      ormManager,
      {} as WorkspaceManyOrAllFlatEntityMapsCacheService,
      { tokenBucketThrottleOrThrow: throttle } as unknown as ThrottlerService,
    ),
    getRepository,
    executeInWorkspaceContext,
    query,
    emitDatabaseBatchEvent,
    throttle,
  };
};

const toggle = (service: PrecaturChatReactionService, emoji = '👍') =>
  service.toggleReaction({
    authContext: userContext,
    messageId: 'message-1',
    emoji,
  });

describe('PrecaturChatReactionService', () => {
  beforeEach(() => {
    mockFieldNames.current = new Set(['body', 'reacoes']);
  });

  it('should toggle in one statement and emit the update event for live screens', async () => {
    const {
      service,
      getRepository,
      executeInWorkspaceContext,
      query,
      emitDatabaseBatchEvent,
      throttle,
    } = buildService();

    await expect(toggle(service)).resolves.toEqual({ '👍': [BRUNO, ANA] });

    // A leitura usa a função da pessoa, no contexto dela
    expect(getRepository).toHaveBeenCalledWith(WORKSPACE_ID, 'mensagemChat', {
      intersectionOf: [ROLE_ID],
    });
    expect(executeInWorkspaceContext.mock.calls[0][1]).toBe(userContext);

    // Uma instrução só, sem ORM, com o id em minúsculo
    expect(query).toHaveBeenCalledTimes(1);
    const [sql, parameters] = query.mock.calls[0] as unknown as [
      string,
      string[],
    ];

    expect(sql).toContain('"_mensagemChat" AS "t"');
    expect(sql).not.toContain('conversaDiretaId');
    expect(parameters).toEqual(['message-1', '👍', ANA]);

    // Evento de atualização com antes (sem a minha) e depois (com a minha)
    expect(emitDatabaseBatchEvent).toHaveBeenCalledTimes(1);
    const [event] = emitDatabaseBatchEvent.mock.calls[0] as unknown as [
      {
        action: string;
        recordsBefore: Record<string, unknown>[];
        recordsAfter: Record<string, unknown>[];
        authContext: unknown;
      },
    ];

    expect(event.action).toBe('updated');
    expect(event.recordsBefore[0].reacoes).toEqual({ '👍': [BRUNO] });
    expect(event.recordsAfter[0].reacoes).toEqual({ '👍': [BRUNO, ANA] });
    expect(event.recordsAfter[0].body).toBe('oi');
    expect(event.authContext).toBe(userContext);
    expect(throttle).toHaveBeenCalledWith(
      `precatur-chat-reaction:${WORKSPACE_ID}:${ANA}`,
      1,
      60,
      60000,
    );
  });

  it('should not let a person react to a message she cannot read', async () => {
    for (const canRead of [false, 'denied'] as const) {
      const { service, query, emitDatabaseBatchEvent } = buildService({
        canRead,
      });

      await expect(toggle(service)).rejects.toThrow(
        'Chat message not found for reaction',
      );
      expect(query).not.toHaveBeenCalled();
      expect(emitDatabaseBatchEvent).not.toHaveBeenCalled();
    }
  });

  it('should answer not found when the statement changes no row (deleted message)', async () => {
    const { service, emitDatabaseBatchEvent } = buildService({
      updatedReactions: null,
    });

    await expect(toggle(service)).rejects.toThrow(
      'Chat message not found for reaction',
    );
    expect(emitDatabaseBatchEvent).not.toHaveBeenCalled();
  });

  it('should keep the saved reaction when the live event fails', async () => {
    const { service } = buildService({
      emitError: new Error('event bus down'),
    });

    await expect(toggle(service)).resolves.toEqual({ '👍': [BRUNO, ANA] });
  });

  it('should normalize a malformed stored value', async () => {
    const { service } = buildService({
      updatedReactions: { '👍': [ANA, 5, null], '💩': [BRUNO] },
    });

    await expect(toggle(service)).resolves.toEqual({ '👍': [ANA] });
  });

  it('should stop at the rate limit before writing', async () => {
    const { service, query } = buildService({
      throttle: jest.fn().mockRejectedValue(new Error('Limit reached')),
    });

    await expect(toggle(service)).rejects.toThrow('Limit reached');
    expect(query).not.toHaveBeenCalled();
  });

  it('should refuse an emoji outside the list', async () => {
    const { service, query } = buildService();

    await expect(toggle(service, '<script>')).rejects.toThrow(
      'Chat reaction emoji not allowed',
    );
    expect(query).not.toHaveBeenCalled();
  });

  it('should refuse access without a logged person', async () => {
    const { service, query } = buildService();

    await expect(
      service.toggleReaction({
        authContext: apiKeyContext,
        messageId: 'message-1',
        emoji: '👍',
      }),
    ).rejects.toThrow('Chat reactions require a logged-in person');
    expect(query).not.toHaveBeenCalled();
  });

  it('should refuse while the workspace has no reactions field', async () => {
    mockFieldNames.current = new Set(['body']);
    const { service, query } = buildService();

    await expect(toggle(service)).rejects.toThrow(
      'Chat reactions field not found in workspace',
    );
    expect(query).not.toHaveBeenCalled();
  });
});
