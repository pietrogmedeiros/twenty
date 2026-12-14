import { isDefined } from 'twenty-shared/utils';

import {
  PRECATUR_NOTIFICATION_PREVIEW_MAX_LENGTH,
  PRECATUR_NOTIFICATION_TASK_CREATED_DUE_GRACE_IN_MS,
  PRECATUR_NOTIFICATION_TASK_DONE_STATUS,
  PRECATUR_NOTIFICATION_TASK_WINDOW_IN_MS,
  PRECATUR_NOTIFICATION_TIME_ZONE,
  PRECATUR_NOTIFICATION_TYPE,
  type PrecaturNotificationType,
} from 'src/modules/precatur-notifications/constants/precatur-notification.constants';

export type PrecaturNotificationInput = {
  destinatarioId: string;
  tipo: PrecaturNotificationType;
  titulo: string;
  texto?: string | null;
  link?: string | null;
  objeto?: string | null;
  registroId?: string | null;
  autorNome?: string | null;
  chave?: string | null;
};

export type PrecaturNotificationChatMessage = {
  id: string;
  body?: string | null;
  targetObjectNameSingular?: string | null;
  targetRecordId?: string | null;
  targetRecordLabel?: string | null;
  mentionedWorkspaceMemberIds?: unknown;
  respondeTrecho?: { autorId?: string | null } | null;
  encaminhadaDe?: unknown;
  createdBy?: {
    workspaceMemberId?: string | null;
    name?: string | null;
  } | null;
};

export type PrecaturNotificationTask = {
  id: string;
  title?: string | null;
  status?: string | null;
  dueAt?: string | Date | null;
  assigneeId?: string | null;
  createdAt?: string | Date | null;
};

export const buildPrecaturPreview = (text: string | null | undefined) => {
  const flat = (text ?? '').replace(/\s+/g, ' ').trim();

  return flat.length > PRECATUR_NOTIFICATION_PREVIEW_MAX_LENGTH
    ? `${flat.slice(0, PRECATUR_NOTIFICATION_PREVIEW_MAX_LENGTH).trimEnd()}…`
    : flat;
};

// Link para a mensagem na caixa "Bate-papos" (abre a conversa e destaca)
export const buildPrecaturChatMessageLink = (
  message: PrecaturNotificationChatMessage,
) =>
  `/chats?conversa=${encodeURIComponent(
    `${message.targetObjectNameSingular}:${message.targetRecordId}`,
  )}&mensagem=${encodeURIComponent(message.id)}`;

export const buildPrecaturRecordLink = (
  objectNameSingular: string,
  recordId: string,
) => `/object/${objectNameSingular}/${recordId}`;

// Menção e resposta: quem foi marcado e o autor da mensagem respondida. Quem
// escreveu não avisa a si mesmo, e quem foi marcado E respondido recebe um
// aviso só (o de menção). Encaminhar não avisa ninguém.
export const buildPrecaturChatNotifications = (
  message: PrecaturNotificationChatMessage,
  actorWorkspaceMemberId: string | null | undefined,
): PrecaturNotificationInput[] => {
  if (
    !isDefined(message.targetObjectNameSingular) ||
    !isDefined(message.targetRecordId) ||
    isDefined(message.encaminhadaDe)
  ) {
    return [];
  }

  const authorId =
    message.createdBy?.workspaceMemberId ?? actorWorkspaceMemberId ?? null;
  const authorName = message.createdBy?.name?.trim() || 'Alguém';
  const recordLabel = message.targetRecordLabel?.trim() || 'um registro';
  const preview = buildPrecaturPreview(message.body);
  const base = {
    texto: preview.length > 0 ? `${recordLabel}: ${preview}` : recordLabel,
    link: buildPrecaturChatMessageLink(message),
    objeto: message.targetObjectNameSingular,
    registroId: message.targetRecordId,
    autorNome: authorName,
  };

  const mentionedIds = (
    Array.isArray(message.mentionedWorkspaceMemberIds)
      ? message.mentionedWorkspaceMemberIds
      : []
  ).filter(
    (memberId): memberId is string =>
      typeof memberId === 'string' && memberId !== authorId,
  );
  const uniqueMentionedIds = [...new Set(mentionedIds)];

  const notifications: PrecaturNotificationInput[] = uniqueMentionedIds.map(
    (destinatarioId) => ({
      ...base,
      destinatarioId,
      tipo: PRECATUR_NOTIFICATION_TYPE.MENTION,
      titulo: `${authorName} mencionou você`,
      chave: `mencao:${message.id}:${destinatarioId}`,
    }),
  );

  const repliedAuthorId = message.respondeTrecho?.autorId ?? null;

  if (
    isDefined(repliedAuthorId) &&
    repliedAuthorId !== authorId &&
    !uniqueMentionedIds.includes(repliedAuthorId)
  ) {
    notifications.push({
      ...base,
      destinatarioId: repliedAuthorId,
      tipo: PRECATUR_NOTIFICATION_TYPE.REPLY,
      titulo: `${authorName} respondeu sua mensagem`,
      chave: `resposta:${message.id}`,
    });
  }

  return notifications;
};

export const buildPrecaturTaskAssignedNotification = ({
  task,
  actorWorkspaceMemberId,
  actorName,
  isReassignment = false,
}: {
  task: PrecaturNotificationTask;
  actorWorkspaceMemberId: string | null | undefined;
  actorName: string | null | undefined;
  isReassignment?: boolean;
}): PrecaturNotificationInput | null => {
  if (
    !isDefined(task.assigneeId) ||
    task.assigneeId === actorWorkspaceMemberId ||
    task.status === PRECATUR_NOTIFICATION_TASK_DONE_STATUS
  ) {
    return null;
  }

  const dueText = isDefined(task.dueAt)
    ? ` · prazo ${formatPrecaturDateTime(task.dueAt)}`
    : '';

  return {
    destinatarioId: task.assigneeId,
    tipo: PRECATUR_NOTIFICATION_TYPE.TASK_ASSIGNED,
    titulo: isDefined(actorName)
      ? `${actorName} ${isReassignment ? 'passou' : 'criou'} uma tarefa para você`
      : isReassignment
        ? 'Tarefa passada para você'
        : 'Nova tarefa para você',
    texto: `${task.title?.trim() || 'Tarefa sem título'}${dueText}`,
    link: buildPrecaturRecordLink('task', task.id),
    objeto: 'task',
    registroId: task.id,
    autorNome: actorName ?? null,
    // Passar de volta (A→B→A) avisa de novo
    chave: null,
  };
};

// Prazo: "vence em breve" (menos de 24 h) e "atrasada" (venceu há menos de
// 24 h). Uma vez cada, para o prazo atual da tarefa (mudar o prazo avisa de
// novo).
export const buildPrecaturTaskDueNotification = (
  task: PrecaturNotificationTask,
  now: Date,
): PrecaturNotificationInput | null => {
  if (
    !isDefined(task.assigneeId) ||
    !isDefined(task.dueAt) ||
    task.status === PRECATUR_NOTIFICATION_TASK_DONE_STATUS
  ) {
    return null;
  }

  const dueAt = new Date(task.dueAt);
  const difference = dueAt.getTime() - now.getTime();

  // Criada já vencendo: o aviso de tarefa nova basta
  if (
    isDefined(task.createdAt) &&
    dueAt.getTime() - new Date(task.createdAt).getTime() <
      PRECATUR_NOTIFICATION_TASK_CREATED_DUE_GRACE_IN_MS
  ) {
    return null;
  }

  if (Math.abs(difference) > PRECATUR_NOTIFICATION_TASK_WINDOW_IN_MS) {
    return null;
  }

  const isOverdue = difference <= 0;
  const dueKey = dueAt.toISOString();

  return {
    destinatarioId: task.assigneeId,
    tipo: isOverdue
      ? PRECATUR_NOTIFICATION_TYPE.TASK_OVERDUE
      : PRECATUR_NOTIFICATION_TYPE.TASK_DUE_SOON,
    titulo: isOverdue ? 'Tarefa atrasada' : 'Tarefa vence em breve',
    texto: `${task.title?.trim() || 'Tarefa sem título'} · ${
      isOverdue ? 'venceu' : 'vence'
    } ${formatPrecaturDateTime(dueAt)}`,
    link: buildPrecaturRecordLink('task', task.id),
    objeto: 'task',
    registroId: task.id,
    autorNome: null,
    chave: `${isOverdue ? 'tarefa-atrasada' : 'tarefa-prazo'}:${task.id}:${dueKey}`,
  };
};

export const buildPrecaturRecordAssignedNotification = ({
  objectNameSingular,
  title,
  record,
  ownerId,
  actorWorkspaceMemberId,
  actorName,
}: {
  objectNameSingular: string;
  title: string;
  record: { id: string; name?: string | null };
  ownerId: string | null | undefined;
  actorWorkspaceMemberId: string | null | undefined;
  actorName: string | null | undefined;
}): PrecaturNotificationInput | null => {
  if (!isDefined(ownerId) || ownerId === actorWorkspaceMemberId) {
    return null;
  }

  return {
    destinatarioId: ownerId,
    tipo: PRECATUR_NOTIFICATION_TYPE.RECORD_ASSIGNED,
    titulo: title,
    texto: record.name?.trim() || 'Sem nome',
    link: buildPrecaturRecordLink(objectNameSingular, record.id),
    objeto: objectNameSingular,
    registroId: record.id,
    autorNome: actorName ?? null,
    chave: null,
  };
};

export const formatPrecaturDateTime = (value: string | Date) =>
  new Date(value).toLocaleString('pt-BR', {
    timeZone: PRECATUR_NOTIFICATION_TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
