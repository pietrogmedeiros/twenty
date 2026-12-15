import { gql } from '@apollo/client';

export const TOGGLE_PRECATUR_DIRECT_REACTION_MUTATION = gql`
  mutation TogglePrecaturDirectReaction(
    $otherMemberId: UUID!
    $messageId: UUID!
    $emoji: String!
  ) {
    togglePrecaturDirectReaction(
      otherMemberId: $otherMemberId
      messageId: $messageId
      emoji: $emoji
    )
  }
`;
