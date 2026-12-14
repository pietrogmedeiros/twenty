import { gql } from '@apollo/client';

export const SEND_PRECATUR_DIRECT_MESSAGE_MUTATION = gql`
  mutation SendPrecaturDirectMessage(
    $otherMemberId: UUID!
    $body: String!
    $replyToMessageId: UUID
  ) {
    sendPrecaturDirectMessage(
      otherMemberId: $otherMemberId
      body: $body
      replyToMessageId: $replyToMessageId
    ) {
      id
    }
  }
`;
