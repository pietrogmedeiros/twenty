import { type PrecaturChatReplySnapshot } from '@/precatur-chat/types/PrecaturChatMessage';
import { type PrecaturChatReactions } from '@/precatur-chat/types/PrecaturChatReactions';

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
  reactions?: PrecaturChatReactions | null;
  createdAt: string;
};

export type PrecaturDirectThreadResult = {
  precaturDirectThread: {
    enabled: boolean;
    reactionsEnabled?: boolean;
    conversationId: string | null;
    otherLastReadAt: string | null;
    messages: PrecaturDirectMessage[];
  };
};
