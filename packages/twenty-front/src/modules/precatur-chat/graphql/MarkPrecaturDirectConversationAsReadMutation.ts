import { gql } from '@apollo/client';

export const MARK_PRECATUR_DIRECT_CONVERSATION_AS_READ_MUTATION = gql`
  mutation MarkPrecaturDirectConversationAsRead($otherMemberId: UUID!) {
    markPrecaturDirectConversationAsRead(otherMemberId: $otherMemberId)
  }
`;
