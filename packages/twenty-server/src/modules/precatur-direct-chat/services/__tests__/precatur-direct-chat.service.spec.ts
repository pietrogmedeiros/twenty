import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { refusePrecaturDirectChatGenericAccess } from 'src/modules/precatur-direct-chat/query-hooks/precatur-direct-chat.pre-query-hooks';
import { PrecaturDirectChatService } from 'src/modules/precatur-direct-chat/services/precatur-direct-chat.service';
import { getPrecaturDirectPair } from 'src/modules/precatur-direct-chat/utils/get-precatur-direct-pair.util';

const WORKSPACE_ID = 'workspace-id';
const ANA = 'aaaaaaaa-0000-4000-8000-000000000001';
const BRUNO = 'bbbbbbbb-0000-4000-8000-000000000002';
const CARLA = 'cccccccc-0000-4000-8000-000000000003';

const buildService = (repositories: Record<string, unknown>) => {
  const getRepository = jest.fn(
    async (_workspaceId: string, objectName: string) =>
      repositories[objectName],
  );

  return {
    service: new PrecaturDirectChatService({
      executeInWorkspaceContext: (callback: () => unknown) => callback(),
      getRepository,
    } as unknown as GlobalWorkspaceOrmManager),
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
    const fromAna = getPrecaturDirectPair(ANA, BRUNO);
    const fromBruno = getPrecaturDirectPair(BRUNO.toUpperCase(), ANA);

    expect(fromAna.conversationId).toBe(fromBruno.conversationId);
    expect(fromAna.ownSide).toBe('A');
    expect(fromBruno.ownSide).toBe('B');
    expect(getPrecaturDirectPair(ANA, CARLA).conversationId).not.toBe(
      fromAna.conversationId,
    );
  });
});

describe('PrecaturDirectChatService.send', () => {
  const buildSendRepositories = (existingConversation: unknown = null) => {
    const conversaDireta = {
      findOne: jest.fn().mockResolvedValue(existingConversation),
      insert: jest.fn().mockResolvedValue(undefined),
      update: jest.fn().mockResolvedValue(undefined),
    };
    const mensagemDireta = {
      findOne: jest.fn().mockResolvedValue(null),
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

    const pair = getPrecaturDirectPair(ANA, BRUNO);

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
        conversaDiretaId: getPrecaturDirectPair(ANA, BRUNO).conversationId,
      },
    });
  });
});

describe('PrecaturDirectChatService.getThread', () => {
  it('should only read the conversation of the logged person pair', async () => {
    const conversaDireta = { findOne: jest.fn().mockResolvedValue(null) };
    const { service } = buildService({ conversaDireta });

    const thread = await service.getThread({
      workspaceId: WORKSPACE_ID,
      workspaceMemberId: ANA,
      otherMemberId: BRUNO,
    });

    expect(conversaDireta.findOne).toHaveBeenCalledWith({
      where: { id: getPrecaturDirectPair(ANA, BRUNO).conversationId },
    });
    expect(thread).toEqual({
      enabled: true,
      conversationId: null,
      otherLastReadAt: null,
      messages: [],
    });
  });

  it('should answer disabled when the workspace has no direct chat', async () => {
    const { service } = new (class {
      service = new PrecaturDirectChatService({
        executeInWorkspaceContext: (callback: () => unknown) => callback(),
        getRepository: jest
          .fn()
          .mockRejectedValue(new Error('Object conversaDireta not found')),
      } as unknown as GlobalWorkspaceOrmManager);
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
