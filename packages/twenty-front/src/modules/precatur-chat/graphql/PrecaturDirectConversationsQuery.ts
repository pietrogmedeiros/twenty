import { gql } from '@apollo/client';

// Conversas diretas de quem está logado (o servidor só devolve as próprias)
export const PRECATUR_DIRECT_CONVERSATIONS_QUERY = gql`
  query PrecaturDirectConversations {
    precaturDirectConversations {
      enabled
      items {
        id
        otherMemberId
        lastMessageAt
        lastMessagePreview
        lastMessageAuthorId
        unreadCount
      }
    }
  }
`;
