import { PRECATUR_DIRECT_TARGET_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturDirectTargetObjectName';
import { type PrecaturChatMessage } from '@/precatur-chat/types/PrecaturChatMessage';
import { type PrecaturDirectMessage } from '@/precatur-chat/types/PrecaturDirectChat';

// A conversa direta reaproveita a lista de mensagens do chat dos registros
export const mapPrecaturDirectMessageToChatMessage = (
  message: PrecaturDirectMessage,
  conversationKey: string,
): PrecaturChatMessage => ({
  __typename: 'PrecaturDirectMessage',
  id: message.id,
  body: message.body,
  targetObjectNameSingular: PRECATUR_DIRECT_TARGET_OBJECT_NAME,
  targetRecordId: conversationKey,
  targetRecordLabel: null,
  mentionedWorkspaceMemberIds: [],
  attachmentIds: [],
  createdAt: message.createdAt,
  editedAt: null,
  respondeTrecho: message.replySnapshot,
  reacoes: message.reactions ?? null,
  createdBy: {
    source: 'MANUAL',
    workspaceMemberId: message.authorId,
    name: message.authorName,
  },
});
