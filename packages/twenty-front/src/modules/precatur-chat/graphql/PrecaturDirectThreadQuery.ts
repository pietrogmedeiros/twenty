import { gql } from '@apollo/client';

export const PRECATUR_DIRECT_THREAD_QUERY = gql`
  query PrecaturDirectThread($otherMemberId: UUID!) {
    precaturDirectThread(otherMemberId: $otherMemberId) {
      enabled
      conversationId
      otherLastReadAt
      messages {
        id
        authorId
        authorName
        body
        replySnapshot
        createdAt
      }
    }
  }
`;
