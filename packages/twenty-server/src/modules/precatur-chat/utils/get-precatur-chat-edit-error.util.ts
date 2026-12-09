import {
  PRECATUR_CHAT_EDIT_WINDOW_GRACE_IN_MS,
  PRECATUR_CHAT_EDIT_WINDOW_IN_MS,
} from 'src/modules/precatur-chat/constants/precatur-chat-edit-window.constant';

export type PrecaturChatEditableMessage = {
  createdAt?: string | Date | null;
  createdBy?: { workspaceMemberId?: string | null } | null;
};

export type PrecaturChatEditError = 'NOT_AUTHOR' | 'WINDOW_EXPIRED';

// Regra da edição: só quem escreveu, e só até 15 min depois de enviar
export const getPrecaturChatEditError = ({
  message,
  workspaceMemberId,
  now,
}: {
  message: PrecaturChatEditableMessage;
  workspaceMemberId: string;
  now: number;
}): PrecaturChatEditError | null => {
  const authorId = message.createdBy?.workspaceMemberId ?? null;

  if (authorId === null || authorId !== workspaceMemberId) {
    return 'NOT_AUTHOR';
  }

  const createdAt =
    message.createdAt === null || message.createdAt === undefined
      ? Number.NaN
      : new Date(message.createdAt).getTime();

  if (
    Number.isNaN(createdAt) ||
    now - createdAt >
      PRECATUR_CHAT_EDIT_WINDOW_IN_MS + PRECATUR_CHAT_EDIT_WINDOW_GRACE_IN_MS
  ) {
    return 'WINDOW_EXPIRED';
  }

  return null;
};
