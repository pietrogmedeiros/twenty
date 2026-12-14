import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { type PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';
import { PrecaturNotificationListener } from 'src/modules/precatur-notifications/listeners/precatur-notification.listener';
import { PrecaturNotificationService } from 'src/modules/precatur-notifications/services/precatur-notification.service';

const WORKSPACE_ID = 'workspace-id';

const buildService = (existingKeys: string[] = []) => {
  const insert = jest.fn().mockResolvedValue(undefined);
  const find = jest
    .fn()
    .mockResolvedValue(existingKeys.map((chave) => ({ id: chave, chave })));
  const ormManager = {
    executeInWorkspaceContext: (callback: () => unknown) => callback(),
    getRepository: jest
      .fn()
      .mockResolvedValue({ insert, find, findOne: jest.fn() }),
  } as unknown as GlobalWorkspaceOrmManager;

  return { service: new PrecaturNotificationService(ormManager), insert };
};

const notification = (chave: string | null) => ({
  destinatarioId: 'member-ana',
  tipo: 'TAREFA_PRAZO' as const,
  titulo: 'Tarefa vence em breve',
  chave,
});

describe('PrecaturNotificationService.create', () => {
  it('should not repeat a notification with a key already sent', async () => {
    const { service, insert } = buildService(['tarefa-prazo:1']);

    const created = await service.create(WORKSPACE_ID, [
      notification('tarefa-prazo:1'),
      notification('tarefa-prazo:2'),
      notification('tarefa-prazo:2'),
      notification(null),
    ]);

    expect(created).toBe(2);
    expect(insert.mock.calls[0][0]).toEqual([
      expect.objectContaining({
        chave: 'tarefa-prazo:2',
        name: 'Tarefa vence em breve',
        lidaEm: null,
        createdBy: expect.objectContaining({
          source: 'SYSTEM',
          name: 'Sistema',
        }),
      }),
      expect.objectContaining({ chave: null }),
    ]);
  });

  it('should not break the caller when the workspace has no bell', async () => {
    const ormManager = {
      executeInWorkspaceContext: (callback: () => unknown) => callback(),
      getRepository: jest.fn().mockRejectedValue(new Error('object not found')),
    } as unknown as GlobalWorkspaceOrmManager;

    await expect(
      new PrecaturNotificationService(ormManager).create(WORKSPACE_ID, [
        notification('x'),
      ]),
    ).resolves.toBe(0);
  });
});

describe('PrecaturNotificationService: sino da pessoa', () => {
  const buildWithRepository = (repository: Record<string, jest.Mock>) =>
    new PrecaturNotificationService({
      executeInWorkspaceContext: (callback: () => unknown) => callback(),
      getRepository: jest.fn().mockResolvedValue(repository),
    } as unknown as GlobalWorkspaceOrmManager);

  it('should list only the logged person notifications with the unread total', async () => {
    const find = jest.fn().mockResolvedValue([
      {
        id: 'n1',
        name: 'Ana mencionou você',
        tipo: 'MENCAO',
        caminho: '/chats',
        lidaEm: null,
        createdAt: '2026-12-14T10:00:00.000Z',
      },
    ]);
    const count = jest.fn().mockResolvedValue(7);
    const service = buildWithRepository({ find, count });

    const result = await service.listForMember({
      workspaceId: WORKSPACE_ID,
      workspaceMemberId: 'member-ana',
      limit: 50,
    });

    expect(find).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { destinatarioId: 'member-ana' },
        take: 50,
      }),
    );
    expect(result).toMatchObject({
      enabled: true,
      unreadCount: 7,
      items: [{ id: 'n1', titulo: 'Ana mencionou você', caminho: '/chats' }],
    });
  });

  it('should answer disabled when the workspace has no bell', async () => {
    const service = new PrecaturNotificationService({
      executeInWorkspaceContext: (callback: () => unknown) => callback(),
      getRepository: jest
        .fn()
        .mockRejectedValue(new Error('Object notificacao not found')),
    } as unknown as GlobalWorkspaceOrmManager);

    await expect(
      service.listForMember({
        workspaceId: WORKSPACE_ID,
        workspaceMemberId: 'member-ana',
        limit: 50,
      }),
    ).resolves.toEqual({ enabled: false, unreadCount: 0, items: [] });
  });

  it('should mark as read only the unread notifications of the person', async () => {
    const count = jest.fn().mockResolvedValue(2);
    const update = jest.fn().mockResolvedValue(undefined);
    const service = buildWithRepository({ count, update });

    const marked = await service.markAsReadForMember({
      workspaceId: WORKSPACE_ID,
      workspaceMemberId: 'member-ana',
      ids: ['n1', 'n2'],
    });

    expect(marked).toBe(2);
    expect(update.mock.calls[0][0]).toMatchObject({
      destinatarioId: 'member-ana',
    });
    expect(update.mock.calls[0][1]).toEqual(
      expect.objectContaining({ lidaEm: expect.any(String) }),
    );
  });
});

describe('PrecaturNotificationListener', () => {
  const buildListener = (isMigrationActive: boolean) => {
    const notificationService = {
      create: jest.fn().mockResolvedValue(1),
      getMemberName: jest.fn().mockResolvedValue('Carlos Lima'),
    } as unknown as PrecaturNotificationService;
    const migrationModeService = {
      isActive: jest.fn().mockResolvedValue(isMigrationActive),
    } as unknown as PrecaturMigrationModeService;

    return {
      listener: new PrecaturNotificationListener(
        migrationModeService,
        notificationService,
      ),
      notificationService,
    };
  };

  const taskUpdate = (diff: Record<string, unknown>) =>
    ({
      workspaceId: WORKSPACE_ID,
      events: [
        {
          workspaceMemberId: 'member-carlos',
          properties: {
            before: { id: 'task-1', assigneeId: null },
            after: { id: 'task-1', title: 'Ligar', assigneeId: 'member-ana' },
            diff,
          },
        },
      ],
    }) as never;

  it('should notify the new assignee of a task', async () => {
    const { listener, notificationService } = buildListener(false);

    await listener.handleTaskUpdated(
      taskUpdate({ assigneeId: { before: null, after: 'member-ana' } }),
    );

    expect(notificationService.create).toHaveBeenCalledWith(WORKSPACE_ID, [
      expect.objectContaining({
        destinatarioId: 'member-ana',
        tipo: 'TAREFA_ATRIBUIDA',
        titulo: 'Carlos Lima passou uma tarefa para você',
      }),
    ]);
  });

  it('should notify when only before/after change (no diff for relations)', async () => {
    const { listener, notificationService } = buildListener(false);

    await listener.handleTaskUpdated(taskUpdate({}));

    expect(notificationService.create).toHaveBeenCalled();
  });

  it('should ignore task changes that do not touch the assignee', async () => {
    const { listener, notificationService } = buildListener(false);

    await listener.handleTaskUpdated({
      workspaceId: WORKSPACE_ID,
      events: [
        {
          workspaceMemberId: 'member-carlos',
          properties: {
            before: { id: 'task-1', title: 'a', assigneeId: 'member-ana' },
            after: { id: 'task-1', title: 'b', assigneeId: 'member-ana' },
            diff: { title: { before: 'a', after: 'b' } },
          },
        },
      ],
    } as never);

    expect(notificationService.create).not.toHaveBeenCalled();
  });

  it('should stay silent in migration mode', async () => {
    const { listener, notificationService } = buildListener(true);

    await listener.handleTaskUpdated(
      taskUpdate({ assigneeId: { before: null, after: 'member-ana' } }),
    );

    expect(notificationService.create).not.toHaveBeenCalled();
  });
});
