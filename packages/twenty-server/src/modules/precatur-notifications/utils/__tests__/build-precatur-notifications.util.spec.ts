import {
  buildPrecaturChatNotifications,
  buildPrecaturRecordAssignedNotification,
  buildPrecaturTaskAssignedNotification,
  buildPrecaturTaskDueNotification,
} from 'src/modules/precatur-notifications/utils/build-precatur-notifications.util';

const AUTHOR = 'member-author';
const ANA = 'member-ana';
const BRUNO = 'member-bruno';

const message = {
  id: 'message-1',
  body: 'Olá @Ana Souza, o documento chegou',
  targetObjectNameSingular: 'negociacao',
  targetRecordId: 'deal-1',
  targetRecordLabel: 'Maria da Silva',
  mentionedWorkspaceMemberIds: [ANA],
  createdBy: { workspaceMemberId: AUTHOR, name: 'Carlos Lima' },
};

describe('buildPrecaturChatNotifications', () => {
  it('should notify the mentioned people with a link to the message', () => {
    expect(buildPrecaturChatNotifications(message, AUTHOR)).toEqual([
      {
        destinatarioId: ANA,
        tipo: 'MENCAO',
        titulo: 'Carlos Lima mencionou você',
        texto: 'Maria da Silva: Olá @Ana Souza, o documento chegou',
        link: '/chats?conversa=negociacao%3Adeal-1&mensagem=message-1',
        objeto: 'negociacao',
        registroId: 'deal-1',
        autorNome: 'Carlos Lima',
        chave: 'mencao:message-1:member-ana',
      },
    ]);
  });

  it('should notify the author of the replied message once', () => {
    const notifications = buildPrecaturChatNotifications(
      {
        ...message,
        mentionedWorkspaceMemberIds: [ANA, ANA, AUTHOR],
        respondeTrecho: { autorId: BRUNO },
      },
      AUTHOR,
    );

    expect(
      notifications.map((item) => [item.destinatarioId, item.tipo]),
    ).toEqual([
      [ANA, 'MENCAO'],
      [BRUNO, 'RESPOSTA'],
    ]);
  });

  it('should not notify a reply to oneself or a mentioned reply author twice', () => {
    expect(
      buildPrecaturChatNotifications(
        {
          ...message,
          mentionedWorkspaceMemberIds: [],
          respondeTrecho: { autorId: AUTHOR },
        },
        AUTHOR,
      ),
    ).toEqual([]);
    expect(
      buildPrecaturChatNotifications(
        { ...message, respondeTrecho: { autorId: ANA } },
        AUTHOR,
      ).map((item) => item.tipo),
    ).toEqual(['MENCAO']);
  });

  it('should not notify anyone about a forwarded message', () => {
    expect(
      buildPrecaturChatNotifications(
        { ...message, encaminhadaDe: { mensagemId: 'x' } },
        AUTHOR,
      ),
    ).toEqual([]);
  });
});

describe('buildPrecaturTaskAssignedNotification', () => {
  const task = {
    id: 'task-1',
    title: 'Conferir certidões',
    status: 'TODO',
    dueAt: '2026-12-15T15:00:00.000Z',
    assigneeId: ANA,
  };

  it('should notify the assignee with the due date in Brasília time', () => {
    expect(
      buildPrecaturTaskAssignedNotification({
        task,
        actorWorkspaceMemberId: AUTHOR,
        actorName: 'Carlos Lima',
      }),
    ).toMatchObject({
      destinatarioId: ANA,
      tipo: 'TAREFA_ATRIBUIDA',
      titulo: 'Carlos Lima criou uma tarefa para você',
      texto: 'Conferir certidões · prazo 15/12, 12:00',
      link: '/object/task/task-1',
    });
  });

  it('should say "passou" when the task is reassigned', () => {
    expect(
      buildPrecaturTaskAssignedNotification({
        task,
        actorWorkspaceMemberId: AUTHOR,
        actorName: 'Carlos Lima',
        isReassignment: true,
      })?.titulo,
    ).toBe('Carlos Lima passou uma tarefa para você');
  });

  it('should skip tasks given to oneself and finished tasks', () => {
    expect(
      buildPrecaturTaskAssignedNotification({
        task,
        actorWorkspaceMemberId: ANA,
        actorName: 'Ana',
      }),
    ).toBeNull();
    expect(
      buildPrecaturTaskAssignedNotification({
        task: { ...task, status: 'DONE' },
        actorWorkspaceMemberId: AUTHOR,
        actorName: 'Carlos',
      }),
    ).toBeNull();
  });
});

describe('buildPrecaturTaskDueNotification', () => {
  const now = new Date('2026-12-15T12:00:00.000Z');
  const task = {
    id: 'task-1',
    title: 'Ligar',
    status: 'TODO',
    assigneeId: ANA,
  };

  it('should warn before the due date and after it once per due date', () => {
    expect(
      buildPrecaturTaskDueNotification(
        { ...task, dueAt: '2026-12-15T20:00:00.000Z' },
        now,
      ),
    ).toMatchObject({
      tipo: 'TAREFA_PRAZO',
      chave: 'tarefa-prazo:task-1:2026-12-15T20:00:00.000Z',
    });
    expect(
      buildPrecaturTaskDueNotification(
        { ...task, dueAt: '2026-12-15T11:00:00.000Z' },
        now,
      ),
    ).toMatchObject({
      tipo: 'TAREFA_ATRASADA',
      titulo: 'Tarefa atrasada',
    });
  });

  it('should not warn about a task created already due', () => {
    expect(
      buildPrecaturTaskDueNotification(
        {
          ...task,
          createdAt: '2026-12-15T11:00:00.000Z',
          dueAt: '2026-12-15T11:00:00.000Z',
        },
        now,
      ),
    ).toBeNull();
  });

  it('should ignore old overdue tasks, far due dates and finished tasks', () => {
    expect(
      buildPrecaturTaskDueNotification(
        { ...task, dueAt: '2026-12-10T12:00:00.000Z' },
        now,
      ),
    ).toBeNull();
    expect(
      buildPrecaturTaskDueNotification(
        { ...task, dueAt: '2026-12-20T12:00:00.000Z' },
        now,
      ),
    ).toBeNull();
    expect(
      buildPrecaturTaskDueNotification(
        { ...task, status: 'DONE', dueAt: '2026-12-15T13:00:00.000Z' },
        now,
      ),
    ).toBeNull();
  });
});

describe('buildPrecaturRecordAssignedNotification', () => {
  it('should notify the new owner, except when they assigned themselves', () => {
    const input = {
      objectNameSingular: 'negociacao',
      title: 'Negócio atribuído a você',
      record: { id: 'deal-1', name: 'Maria da Silva' },
      ownerId: ANA,
      actorName: undefined,
    };

    expect(
      buildPrecaturRecordAssignedNotification({
        ...input,
        actorWorkspaceMemberId: undefined,
      }),
    ).toMatchObject({
      destinatarioId: ANA,
      tipo: 'CARD_ATRIBUIDO',
      texto: 'Maria da Silva',
      link: '/object/negociacao/deal-1',
    });
    expect(
      buildPrecaturRecordAssignedNotification({
        ...input,
        actorWorkspaceMemberId: ANA,
      }),
    ).toBeNull();
  });
});
