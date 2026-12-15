import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { type WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { PrecaturChatMessageEditGuardService } from 'src/modules/precatur-chat/services/precatur-chat-message-edit-guard.service';

const AUTHOR_ID = 'member-author';
const OTHER_ID = 'member-other';

const userContext = (workspaceMemberId: string) =>
  ({
    type: 'user',
    workspace: { id: 'workspace-id' },
    workspaceMemberId,
    workspaceMember: {
      id: workspaceMemberId,
      name: { firstName: 'Pessoa', lastName: 'Logada' },
    },
  }) as unknown as WorkspaceAuthContext;

const apiKeyContext = {
  type: 'apiKey',
  workspace: { id: 'workspace-id' },
} as unknown as WorkspaceAuthContext;

const buildService = (messages: Record<string, unknown>[]) => {
  const find = jest.fn().mockResolvedValue(messages);
  const ormManager = {
    executeInWorkspaceContext: (callback: () => unknown) => callback(),
    getRepository: jest.fn().mockResolvedValue({ find }),
  } as unknown as GlobalWorkspaceOrmManager;
  // Sem o campo de versões: a edição segue, só não guarda o texto antigo
  const flatEntityMapsCacheService = {
    getOrRecomputeManyOrAllFlatEntityMaps: jest.fn().mockResolvedValue({
      flatObjectMetadataMaps: {
        byUniversalIdentifier: {},
        universalIdentifierById: {},
        universalIdentifiersByApplicationId: {},
      },
      flatFieldMetadataMaps: {
        byUniversalIdentifier: {},
        universalIdentifierById: {},
        universalIdentifiersByApplicationId: {},
      },
    }),
  } as unknown as WorkspaceManyOrAllFlatEntityMapsCacheService;

  return {
    service: new PrecaturChatMessageEditGuardService(
      ormManager,
      flatEntityMapsCacheService,
    ),
    find,
  };
};

const recentMessage = {
  id: 'message-1',
  createdAt: new Date().toISOString(),
  createdBy: { workspaceMemberId: AUTHOR_ID },
};

describe('PrecaturChatMessageEditGuardService', () => {
  describe('prepareCreate', () => {
    it('should refuse upsert from a person', async () => {
      const { service } = buildService([]);

      await expect(
        service.prepareCreate({
          authContext: userContext(AUTHOR_ID),
          records: [{ id: 'message-of-someone-else', body: 'novo texto' }],
          upsert: true,
        }),
      ).rejects.toThrow('Chat messages cannot be upserted');
    });

    it('should sign as the logged person and drop dates sent by the browser', async () => {
      const { service } = buildService([]);
      const record: Record<string, unknown> = {
        body: 'oi',
        createdBy: { name: 'Outra pessoa', workspaceMemberId: OTHER_ID },
        createdAt: '2020-01-01T00:00:00.000Z',
        editedAt: '2020-01-01T00:00:00.000Z',
        respondeTrecho: { texto: 'citação inventada' },
      };

      await service.prepareCreate({
        authContext: userContext(AUTHOR_ID),
        records: [record],
        upsert: false,
      });

      expect(record).toEqual({
        body: 'oi',
        createdBy: {
          workspaceMemberId: AUTHOR_ID,
          source: 'MANUAL',
          name: 'Pessoa Logada',
          context: {},
        },
      });
    });

    it('should leave API keys untouched', async () => {
      const { service } = buildService([]);
      const record = { body: 'aviso', createdBy: { name: 'Sistema' } };

      await service.prepareCreate({
        authContext: apiKeyContext,
        records: [record],
        upsert: true,
      });

      expect(record.createdBy).toEqual({ name: 'Sistema' });
    });
  });

  describe('prepareCreate: responder e encaminhar', () => {
    const THREAD = {
      targetObjectNameSingular: 'negociacao',
      targetRecordId: 'deal-1',
    };
    const original = {
      id: 'original-1',
      ...THREAD,
      targetRecordLabel: 'Maria',
      body: 'Documento chegou',
      attachmentIds: ['attachment-1'],
      mentionedWorkspaceMemberIds: [OTHER_ID],
      createdAt: '2026-12-10T12:00:00.000Z',
      createdBy: { workspaceMemberId: OTHER_ID, name: 'Outra Pessoa' },
    };
    const ALL_FIELDS = new Set([
      'respondeMensagemId',
      'respondeTrecho',
      'encaminhadaDeMensagemId',
      'encaminhadaDe',
    ]);

    const buildWithFields = (
      messages: Record<string, unknown>[],
      fieldNames: Set<string> = ALL_FIELDS,
    ) => {
      const built = buildService(messages);

      jest
        .spyOn(
          built.service as unknown as {
            getMessageFieldNames: () => Promise<Set<string>>;
          },
          'getMessageFieldNames',
        )
        .mockResolvedValue(fieldNames);

      return built;
    };

    it('should quote the original written by the server', async () => {
      const { service } = buildWithFields([original]);
      const record: Record<string, unknown> = {
        ...THREAD,
        body: 'Obrigado',
        respondeMensagemId: 'original-1',
      };

      await service.prepareCreate({
        authContext: userContext(AUTHOR_ID),
        records: [record],
        upsert: false,
      });

      expect(record.respondeTrecho).toEqual({
        mensagemId: 'original-1',
        autorId: OTHER_ID,
        autorNome: 'Outra Pessoa',
        texto: 'Documento chegou',
        temAnexo: true,
        criadaEm: '2026-12-10T12:00:00.000Z',
      });
      expect(record.body).toBe('Obrigado');
    });

    it('should refuse replying to a message of another conversation', async () => {
      const { service } = buildWithFields([original]);

      await expect(
        service.prepareCreate({
          authContext: userContext(AUTHOR_ID),
          records: [
            {
              targetObjectNameSingular: 'negociacao',
              targetRecordId: 'deal-2',
              body: 'x',
              respondeMensagemId: 'original-1',
            },
          ],
          upsert: false,
        }),
      ).rejects.toThrow('Original chat message not found');
    });

    it('should copy text and attachments of the original when forwarding', async () => {
      const { service } = buildWithFields([original]);
      const record: Record<string, unknown> = {
        targetObjectNameSingular: 'precatorio',
        targetRecordId: 'precatorio-9',
        body: 'texto trocado no navegador',
        attachmentIds: [],
        mentionedWorkspaceMemberIds: ['someone'],
        encaminhadaDeMensagemId: 'original-1',
      };

      await service.prepareCreate({
        authContext: userContext(AUTHOR_ID),
        records: [record],
        upsert: false,
      });

      expect(record).toMatchObject({
        body: 'Documento chegou',
        attachmentIds: ['attachment-1'],
        mentionedWorkspaceMemberIds: [],
        encaminhadaDe: {
          mensagemId: 'original-1',
          autorId: OTHER_ID,
          autorNome: 'Outra Pessoa',
          objeto: 'negociacao',
          registroId: 'deal-1',
          registroLabel: 'Maria',
        },
      });
    });

    it('should keep the first author when forwarding a forwarded message', async () => {
      const firstOrigin = {
        mensagemId: 'first',
        autorId: 'member-first',
        autorNome: 'Primeira Pessoa',
        criadaEm: '2026-12-01T10:00:00.000Z',
        objeto: 'negociacao',
        registroId: 'deal-0',
        registroLabel: 'João',
      };
      const { service } = buildWithFields([
        { ...original, encaminhadaDe: firstOrigin },
      ]);
      const record: Record<string, unknown> = {
        ...THREAD,
        encaminhadaDeMensagemId: 'original-1',
      };

      await service.prepareCreate({
        authContext: userContext(AUTHOR_ID),
        records: [record],
        upsert: false,
      });

      expect(record.encaminhadaDe).toEqual(firstOrigin);
    });

    it('should refuse forwarding a message that does not exist', async () => {
      const { service } = buildWithFields([]);

      await expect(
        service.prepareCreate({
          authContext: userContext(AUTHOR_ID),
          records: [{ ...THREAD, encaminhadaDeMensagemId: 'missing' }],
          upsert: false,
        }),
      ).rejects.toThrow('Original chat message not found');
    });

    it('should not write the quote while the workspace lacks the field', async () => {
      const { service } = buildWithFields([original], new Set());
      const record: Record<string, unknown> = {
        ...THREAD,
        body: 'ok',
        respondeMensagemId: 'original-1',
      };

      await service.prepareCreate({
        authContext: userContext(AUTHOR_ID),
        records: [record],
        upsert: false,
      });

      expect(record.respondeTrecho).toBeUndefined();
    });
  });

  describe('validateEdit', () => {
    it('should stamp the edit time on the server for the author', async () => {
      const { service } = buildService([recentMessage]);
      const data: Record<string, unknown> = {
        body: 'corrigido',
        editedAt: null,
      };

      await service.validateEdit({
        authContext: userContext(AUTHOR_ID),
        recordIds: ['message-1'],
        data,
      });

      expect(typeof data.editedAt).toBe('string');
      expect(
        Math.abs(new Date(data.editedAt as string).getTime() - Date.now()),
      ).toBeLessThan(5000);
    });

    it('should refuse someone who is not the author', async () => {
      const { service } = buildService([recentMessage]);

      await expect(
        service.validateEdit({
          authContext: userContext(OTHER_ID),
          recordIds: ['message-1'],
          data: { body: 'invadido' },
        }),
      ).rejects.toThrow('can only be changed by its author');
    });

    it('should refuse editing several messages at once', async () => {
      const { service } = buildService([
        recentMessage,
        { ...recentMessage, id: 'message-2' },
      ]);

      await expect(
        service.validateEdit({
          authContext: userContext(AUTHOR_ID),
          recordIds: ['message-1', 'message-2'],
          data: { body: 'mesmo texto' },
        }),
      ).rejects.toThrow('must target a single message');
    });

    it('should refuse writing previous versions from the browser', async () => {
      const { service } = buildService([recentMessage]);

      await expect(
        service.validateEdit({
          authContext: userContext(AUTHOR_ID),
          recordIds: ['message-1'],
          data: { body: 'x', versoesAnteriores: [] },
        }),
      ).rejects.toThrow('cannot be edited');
    });

    it('should refuse writing reactions from the browser (only the reaction mutation does)', async () => {
      const { service } = buildService([recentMessage]);

      await expect(
        service.validateEdit({
          authContext: userContext(OTHER_ID),
          recordIds: ['message-1'],
          data: { reacoes: { '👍': [OTHER_ID] } },
        }),
      ).rejects.toThrow('only change through the reaction mutation');
    });

    it('should refuse reactions from the generic API for any access type', async () => {
      const { service } = buildService([recentMessage]);

      await expect(
        service.validateEdit({
          authContext: apiKeyContext,
          recordIds: ['message-1'],
          data: { reacoes: { '👍': ['x'] } },
        }),
      ).rejects.toThrow('only change through the reaction mutation');
    });

    it('should drop reactions sent on creation by any access type', async () => {
      const { service } = buildService([]);
      const records: Record<string, unknown>[] = [
        { body: 'oi', reacoes: { '👍': ['x'] } },
      ];

      await service.prepareCreate({
        authContext: apiKeyContext,
        records,
        upsert: true,
      });

      expect(records[0]).toEqual({ body: 'oi' });
    });

    it('should refuse editing a forwarded message', async () => {
      const { service } = buildService([
        { ...recentMessage, encaminhadaDe: { mensagemId: 'original' } },
      ]);

      await expect(
        service.validateEdit({
          authContext: userContext(AUTHOR_ID),
          recordIds: ['message-1'],
          data: { body: 'texto trocado' },
        }),
      ).rejects.toThrow('Forwarded chat messages cannot be edited');
    });

    it('should refuse changing the message id', async () => {
      const { service } = buildService([recentMessage]);

      await expect(
        service.validateEdit({
          authContext: userContext(AUTHOR_ID),
          recordIds: ['message-1'],
          data: { id: 'other-id' },
        }),
      ).rejects.toThrow('cannot be edited');
    });
  });

  describe('validateAuthorOnly', () => {
    it('should let the author delete an old message', async () => {
      const { service, find } = buildService([
        { ...recentMessage, createdAt: '2020-01-01T00:00:00.000Z' },
      ]);

      await expect(
        service.validateAuthorOnly({
          authContext: userContext(AUTHOR_ID),
          recordIds: ['message-1'],
          withDeleted: true,
        }),
      ).resolves.toBeUndefined();
      expect(find).toHaveBeenCalledWith(
        expect.objectContaining({ withDeleted: true }),
      );
    });

    it('should refuse deleting messages of other people', async () => {
      const { service } = buildService([recentMessage]);

      await expect(
        service.validateAuthorOnly({
          authContext: userContext(OTHER_ID),
          recordIds: ['message-1'],
          withDeleted: false,
        }),
      ).rejects.toThrow('can only be changed by its author');
    });

    it('should refuse deleting system messages', async () => {
      const { service } = buildService([
        { ...recentMessage, createdBy: { workspaceMemberId: null } },
      ]);

      await expect(
        service.validateAuthorOnly({
          authContext: userContext(AUTHOR_ID),
          recordIds: ['message-1'],
          withDeleted: false,
        }),
      ).rejects.toThrow('can only be changed by its author');
    });

    it('should refuse a filter without explicit ids', async () => {
      const { service } = buildService([recentMessage]);

      await expect(
        service.validateAuthorOnly({
          authContext: userContext(AUTHOR_ID),
          recordIds: null,
          withDeleted: false,
        }),
      ).rejects.toThrow('requires explicit record ids');
    });
  });
});
