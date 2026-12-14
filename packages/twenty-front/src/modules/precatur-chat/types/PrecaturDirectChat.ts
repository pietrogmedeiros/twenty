import { type PrecaturChatReplySnapshot } from '@/precatur-chat/types/PrecaturChatMessage';

export type PrecaturDirectConversation = {
  id: string;
  otherMemberId: string;
  lastMessageAt: string | null;
  lastMessagePreview: string | null;
  lastMessageAuthorId: string | null;
  unreadCount: number;
};

export type PrecaturDirectConversationsResult = {
  precaturDirectConversations: {
    enabled: boolean;
    items: PrecaturDirectConversation[];
  };
};

export type PrecaturDirectMessage = {
  id: string;
  authorId: string | null;
  authorName: string;
  body: string;
  replySnapshot: PrecaturChatReplySnapshot | null;
  createdAt: string;
};

export type PrecaturDirectThreadResult = {
  precaturDirectThread: {
    enabled: boolean;
    conversationId: string | null;
    otherLastReadAt: string | null;
    messages: PrecaturDirectMessage[];
  };
};
