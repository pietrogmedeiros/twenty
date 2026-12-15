import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { type ThrottlerService } from 'src/engine/core-modules/throttler/throttler.service';
import { type WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { type TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { refusePrecaturPrivateTargets } from 'src/modules/precatur-private-objects/query-hooks/precatur-private-target.pre-query-hooks';
import { refusePrecaturDirectChatGenericAccess } from 'src/modules/precatur-direct-chat/query-hooks/precatur-direct-chat.pre-query-hooks';
import { PrecaturDirectChatService } from 'src/modules/precatur-direct-chat/services/precatur-direct-chat.service';
import { getPrecaturDirectPair } from 'src/modules/precatur-direct-chat/utils/get-precatur-direct-pair.util';

const WORKSPACE_ID = '0e3f7a52-0000-4000-8000-0000000000aa';
const ANA = 'aaaaaaaa-0000-4000-8000-000000000001';
const BRUNO = 'bbbbbbbb-0000-4000-8000-000000000002';
const CARLA = 'cccccccc-0000-4000-8000-000000000003';
const SECRET = 'segredo-do-servidor';

const twentyConfigService = {
  get: jest.fn().mockReturnValue(SECRET),
} as unknown as TwentyConfigService;
const throttlerService = {
  tokenBucketThrottleOrThrow: jest.fn().mockResolvedValue(1),
} as unknown as ThrottlerService;

// Campos de mensagemDireta no workspace (o de reações pode faltar)
const mockFieldNames = { current: new Set(['body', 'reacoes']) };

jest.mock(
  'src/modules/precatur-chat/utils/get-precatur-object-metadata-context.util',
  () => ({
    getPrecaturObjectMetadataContext: jest.fn(async () => ({
      flatObjectMetadata: {
        nameSingular: 'mensagemDireta',
        applicationUniversalIdentifier: 'custom-application',
      },
      flatFieldMetadataMaps: {},
      fieldNames: mockFieldNames.current,
    })),
  }),
);

const flatEntityMapsCacheService =
  {} as unknown as WorkspaceManyOrAllFlatEntityMapsCacheService;

const pairOf = (own: string, other: string) =>
  getPrecaturDirectPair(own, other, SECRET);

const buildService = (repositories: Record<string, unknown>) => {
  const getRepository = jest.fn(
    async (_workspaceId: string, objectName: string) =>
      repositories[objectName],
  );

  return {
    service: new PrecaturDirectChatService(
      {
        executeInWorkspaceContext: (callback: () => unknown) => callback(),
        getRepository,
      } as unknown as GlobalWorkspaceOrmManager,
      twentyConfigService,
      throttlerService,
      flatEntityMapsCacheService,
    ),
    getRepository,
  };
};

const members = {
  findOne: jest.fn(async ({ where: { id } }: { where: { id: string } }) =>
    [ANA, BRUNO].includes(id)
      ? { id, name: { firstName: id === ANA ? 'Ana' : 'Bruno', lastName: '' } }
      : null,
  ),
};

describe('getPrecaturDirectPair', () => {
  it('should give the same conversation for both people', () => {
    const fromAna = pairOf(ANA, BRUNO);
    const fromBruno = pairOf(BRUNO.toUpperCase(), ANA);

    expect(fromAna.conversationId).toBe(fromBruno.conversationId);
    expect(fromAna.ownSide).toBe('A');
    expect(fromBruno.ownSide).toBe('B');
    expect(pairOf(ANA, CARLA).conversationId).not.toBe(fromAna.conversationId);
    // Sem o segredo do servidor, o id é outro (não dá para calcular de fora)
    expect(getPrecaturDirectPair(ANA, BRUNO, 'outro').conversationId).not.toBe(
      fromAna.conversationId,
    );
  });
});

describe('PrecaturDirectChatService.send', () => {
  const buildSendRepositories = (existingConversation: unknown = null) => {
    const conversaDireta = {
      find: jest
        .fn()
        .mockResolvedValue(existingConversation ? [existingConversation] : []),
      findOne: jest.fn().mockResolvedValue(existingConversation),
      insert: jest.fn().mockResolvedValue(undefined),
      update: jest.fn().mockResolvedValue(undefined),
    };
    const mensagemDireta = {
      findOne: jest.fn(async ({ where }: { where: { id: string } }) =>
        where.id === 'message-1'
          ? { id: 'message-1', createdAt: '2026-12-14T12:00:00.000Z' }
          : null,
      ),
      insert: jest
        .fn()
        .mockResolvedValue({ identifiers: [{ id: 'message-1' }] }),
    };

    return {
      repositories: {
        workspaceMember: members,
        conversaDireta,
        mensagemDireta,
      },
      conversaDireta,
      mensagemDireta,
    };
  };

  it('should create the pair conversation and sign as the logged person', async () => {
    const { repositories, conversaDireta, mensagemDireta } =
      buildSendRepositories();
    const { service } = buildService(repositories);

    const message = await service.send({
      workspaceId: WORKSPACE_ID,
      workspaceMemberId: ANA,
      otherMemberId: BRUNO,
      body: '  Oi Bruno  ',
      replyToMessageId: null,
    });

    const pair = pairOf(ANA, BRUNO);

    expect(conversaDireta.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        id: pair.conversationId,
        membroAId: ANA,
        membroBId: BRUNO,
      }),
    );
    expect(mensagemDireta.insert).toHaveBeenCalledWith(
      expect.objectContaining({
        conversaDiretaId: pair.conversationId,
        autorId: ANA,
        body: 'Oi Bruno',
        createdBy: expect.objectContaining({
          workspaceMemberId: ANA,
          name: 'Ana',
        }),
      }),
    );
    expect(conversaDireta.update).toHaveBeenCalledWith(
      { id: pair.conversationId },
      expect.objectContaining({
        ultimaMensagemTexto: 'Oi Bruno',
        ultimaMensagemAutorId: ANA,
        lidoAteA: expect.any(String),
      }),
    );
    expect(message).toMatchObject({ id: 'message-1', body: 'Oi Bruno' });
  });

  it('should refuse writing to someone outside the workspace or to oneself', async () => {
    const { repositories } = buildSendRepositories();
    const { service } = buildService(repositories);

    await expect(
      service.send({
        workspaceId: WORKSPACE_ID,
        workspaceMemberId: ANA,
        otherMemberId: CARLA,
        body: 'oi',
        replyToMessageId: null,
      }),
    ).rejects.toThrow('member not found');
    await expect(
      service.send({
        workspaceId: WORKSPACE_ID,
        workspaceMemberId: ANA,
        otherMemberId: ANA,
        body: 'oi',
        replyToMessageId: null,
      }),
    ).rejects.toThrow('needs another person');
    await expect(
      service.send({
        workspaceId: WORKSPACE_ID,
        workspaceMemberId: ANA,
        otherMemberId: BRUNO,
        body: '   ',
        replyToMessageId: null,
      }),
    ).rejects.toThrow('body is empty');
  });

  it('should only reply to a message of the same conversation', async () => {
    const { repositories, mensagemDireta } = buildSendRepositories({
      id: 'existing',
    });
    const { service } = buildService(repositories);

    await expect(
      service.send({
        workspaceId: WORKSPACE_ID,
        workspaceMemberId: ANA,
        otherMemberId: BRUNO,
        body: 'resposta',
        replyToMessageId: 'message-of-another-conversation',
      }),
    ).rejects.toThrow('Original direct message not found');

    expect(mensagemDireta.findOne).toHaveBeenCalledWith({
      where: {
        id: 'message-of-another-conversation',
        conversaDiretaId: 'existing',
      },
    });
  });
});

describe('PrecaturDirectChatService.getThread', () => {
  it('should only read the conversation of the logged person pair', async () => {
    const conversaDireta = { find: jest.fn().mockResolvedValue([]) };
    const { service } = buildService({ conversaDireta });

    const thread = await service.getThread({
      workspaceId: WORKSPACE_ID,
      workspaceMemberId: ANA,
      otherMemberId: BRUNO,
    });

    // Busca pelo par de quem está logado (Ana) com a outra pessoa
    expect(conversaDireta.find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { membroAId: ANA, membroBId: BRUNO },
      }),
    );
    expect(thread).toEqual({
      enabled: true,
      reactionsEnabled: true,
      conversationId: null,
      otherLastReadAt: null,
      messages: [],
    });
  });

  it('should answer disabled when the workspace has no direct chat', async () => {
    const { service } = new (class {
      service = new PrecaturDirectChatService(
        {
          executeInWorkspaceContext: (callback: () => unknown) => callback(),
          getRepository: jest
            .fn()
            .mockRejectedValue(new Error('Object conversaDireta not found')),
        } as unknown as GlobalWorkspaceOrmManager,
        twentyConfigService,
        throttlerService,
        flatEntityMapsCacheService,
      );
    })();

    await expect(
      service.listConversations({
        workspaceId: WORKSPACE_ID,
        workspaceMemberId: ANA,
      }),
    ).resolves.toEqual({ enabled: false, items: [] });
  });
});

describe('refusePrecaturDirectChatGenericAccess', () => {
  const context = (type: string) =>
    ({
      type,
      workspace: { id: WORKSPACE_ID },
    }) as unknown as WorkspaceAuthContext;

  it('should refuse logged people (even admins) and other access kinds', () => {
    expect(() =>
      refusePrecaturDirectChatGenericAccess(context('user')),
    ).toThrow('only available through their own queries');
    expect(() =>
      refusePrecaturDirectChatGenericAccess(context('application')),
    ).toThrow('only available through their own queries');
  });

  it('should let the server and integrations through', () => {
    expect(() =>
      refusePrecaturDirectChatGenericAccess(context('system')),
    ).not.toThrow();
    expect(() =>
      refusePrecaturDirectChatGenericAccess(context('apiKey')),
    ).not.toThrow();
  });
});

describe('refusePrecaturPrivateTargets', () => {
  const context = (type: string) =>
    ({
      type,
      workspace: { id: WORKSPACE_ID },
    }) as unknown as WorkspaceAuthContext;

  it('should refuse linking notes, tasks or files to a direct conversation', () => {
    expect(() =>
      refusePrecaturPrivateTargets(context('user'), {
        noteId: 'n1',
        targetConversaDiretaId: 'c1',
      }),
    ).toThrow('cannot be linked to private');
    expect(() =>
      refusePrecaturPrivateTargets(context('user'), [
        { noteId: 'n1', targetNegociacaoId: 'd1' },
        { noteId: 'n2', targetMensagemDireta: { connect: { where: {} } } },
      ]),
    ).toThrow('cannot be linked to private');
  });

  it('should allow ordinary links and the server', () => {
    expect(() =>
      refusePrecaturPrivateTargets(context('user'), {
        noteId: 'n1',
        targetNegociacaoId: 'd1',
      }),
    ).not.toThrow();
    expect(() =>
      refusePrecaturPrivateTargets(context('system'), {
        targetConversaDiretaId: 'c1',
      }),
    ).not.toThrow();
  });
});

describe('PrecaturDirectChatService.markAsRead', () => {
  it('should only move the read mark forward, up to the last seen message', async () => {
    const conversaDireta = {
      find: jest.fn().mockResolvedValue([
        {
          id: 'c1',
          lidoAteA: '2026-12-14T12:00:00.000Z',
          lidoAteB: null,
        },
      ]),
      update: jest.fn().mockResolvedValue(undefined),
    };
    const { service } = buildService({ conversaDireta });

    await service.markAsRead({
      workspaceId: WORKSPACE_ID,
      workspaceMemberId: ANA,
      otherMemberId: BRUNO,
      upTo: new Date('2026-12-14T11:00:00.000Z'),
    });
    expect(conversaDireta.update).not.toHaveBeenCalled();

    await service.markAsRead({
      workspaceId: WORKSPACE_ID,
      workspaceMemberId: ANA,
      otherMemberId: BRUNO,
      upTo: new Date('2026-12-14T13:00:00.000Z'),
    });
    expect(conversaDireta.update).toHaveBeenCalledWith(
      { id: 'c1' },
      // +1 ms: cobre os microssegundos que o banco guarda na mensagem
      { lidoAteA: '2026-12-14T13:00:00.001Z' },
    );
  });
});

describe('PrecaturDirectChatService.toggleReaction', () => {
  const conversationOf = (own: string, other: string) => {
    const pair = pairOf(own, other);

    return {
      id: pair.conversationId,
      membroAId: pair.memberAId,
      membroBId: pair.memberBId,
    };
  };

  // A mensagem é da conversa ANA × BRUNO. O "banco" simulado aplica o mesmo
  // filtro do UPDATE (id da mensagem E conversa do par).
  const buildReactionService = ({
    conversations = [conversationOf(ANA, BRUNO)],
    storedReactions = {} as Record<string, string[]>,
    throttle = jest.fn().mockResolvedValue(1),
  } = {}) => {
    const message = {
      id: 'message-1',
      conversaDiretaId: conversationOf(ANA, BRUNO).id,
      reacoes: storedReactions,
    };
    const query = jest.fn(async (_sql: string, parameters: string[]) => {
      const [messageId, emoji, memberId, conversationId] = parameters;

      if (
        messageId !== message.id ||
        conversationId !== message.conversaDiretaId
      ) {
        return [];
      }

      const current = message.reacoes[emoji] ?? [];

      message.reacoes = {
        ...message.reacoes,
        [emoji]: current.includes(memberId)
          ? current.filter((id) => id !== memberId)
          : [...current, memberId],
      };

      return [{ reacoes: message.reacoes }];
    });
    const conversaDireta = {
      find: jest.fn(
        async ({
          where,
        }: {
          where: { membroAId: string; membroBId: string };
        }) =>
          conversations.filter(
            (conversation) =>
              conversation.membroAId === where.membroAId &&
              conversation.membroBId === where.membroBId,
          ),
      ),
    };
    const service = new PrecaturDirectChatService(
      {
        executeInWorkspaceContext: (callback: () => unknown) => callback(),
        getRepository: jest.fn(async () => conversaDireta),
        getGlobalWorkspaceDataSource: jest.fn().mockResolvedValue({ query }),
      } as unknown as GlobalWorkspaceOrmManager,
      twentyConfigService,
      {
        tokenBucketThrottleOrThrow: throttle,
      } as unknown as ThrottlerService,
      flatEntityMapsCacheService,
    );

    return { service, query, throttle };
  };

  beforeEach(() => {
    mockFieldNames.current = new Set(['body', 'reacoes']);
  });

  it('should toggle the reaction in one statement filtered by the pair conversation', async () => {
    const { service, query, throttle } = buildReactionService({
      storedReactions: { '👍': [BRUNO] },
    });

    const reactions = await service.toggleReaction({
      workspaceId: WORKSPACE_ID,
      workspaceMemberId: ANA.toUpperCase(),
      otherMemberId: BRUNO,
      messageId: 'message-1',
      emoji: '👍',
    });

    expect(reactions).toEqual({ '👍': [BRUNO, ANA] });
    expect(query).toHaveBeenCalledTimes(1);

    const [sql, parameters, , options] = query.mock.calls[0] as unknown as [
      string,
      string[],
      unknown,
      { shouldBypassPermissionChecks: boolean },
    ];

    expect(sql).toContain('UPDATE "workspace_');
    expect(sql).toContain('"_mensagemDireta" AS "t"');
    expect(sql).toContain('"t"."conversaDiretaId" = $4::uuid');
    // Id do membro sempre em minúsculo
    expect(parameters).toEqual([
      'message-1',
      '👍',
      ANA,
      conversationOf(ANA, BRUNO).id,
    ]);
    expect(options).toEqual({ shouldBypassPermissionChecks: true });
    expect(throttle).toHaveBeenCalledWith(
      `precatur-direct-reaction:${WORKSPACE_ID}:${ANA}`,
      1,
      60,
      60000,
    );
  });

  it('should not reach a message of another conversation', async () => {
    // CARLA tem conversa própria com o BRUNO e tenta a mensagem da ANA
    const { service, query } = buildReactionService({
      conversations: [conversationOf(ANA, BRUNO), conversationOf(CARLA, BRUNO)],
    });

    await expect(
      service.toggleReaction({
        workspaceId: WORKSPACE_ID,
        workspaceMemberId: CARLA,
        otherMemberId: BRUNO,
        messageId: 'message-1',
        emoji: '👍',
      }),
    ).rejects.toThrow('Direct message not found for reaction');
    // O UPDATE rodou com a conversa da CARLA e não achou a mensagem
    expect(query).toHaveBeenCalledTimes(1);
    expect((query.mock.calls[0] as unknown as [string, string[]])[1][3]).toBe(
      conversationOf(CARLA, BRUNO).id,
    );
  });

  it('should not touch the database without a conversation of the pair', async () => {
    const { service, query } = buildReactionService({ conversations: [] });

    await expect(
      service.toggleReaction({
        workspaceId: WORKSPACE_ID,
        workspaceMemberId: ANA,
        otherMemberId: BRUNO,
        messageId: 'message-1',
        emoji: '👍',
      }),
    ).rejects.toThrow('Direct message not found for reaction');
    expect(query).not.toHaveBeenCalled();
  });

  it('should refuse an emoji outside the list', async () => {
    const { service, query } = buildReactionService();

    await expect(
      service.toggleReaction({
        workspaceId: WORKSPACE_ID,
        workspaceMemberId: ANA,
        otherMemberId: BRUNO,
        messageId: 'message-1',
        emoji: '💩',
      }),
    ).rejects.toThrow('Direct reaction emoji not allowed');
    expect(query).not.toHaveBeenCalled();
  });

  it('should stop at the rate limit before writing', async () => {
    const { service, query } = buildReactionService({
      throttle: jest.fn().mockRejectedValue(new Error('Limit reached')),
    });

    await expect(
      service.toggleReaction({
        workspaceId: WORKSPACE_ID,
        workspaceMemberId: ANA,
        otherMemberId: BRUNO,
        messageId: 'message-1',
        emoji: '👍',
      }),
    ).rejects.toThrow('Limit reached');
    expect(query).not.toHaveBeenCalled();
  });

  it('should refuse while the workspace has no reactions field', async () => {
    mockFieldNames.current = new Set(['body']);
    const { service, query } = buildReactionService();

    await expect(
      service.toggleReaction({
        workspaceId: WORKSPACE_ID,
        workspaceMemberId: ANA,
        otherMemberId: BRUNO,
        messageId: 'message-1',
        emoji: '👍',
      }),
    ).rejects.toThrow('Direct reactions field not found in workspace');
    expect(query).not.toHaveBeenCalled();
  });
});
