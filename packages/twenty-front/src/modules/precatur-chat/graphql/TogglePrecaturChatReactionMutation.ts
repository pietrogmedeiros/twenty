import { gql } from '@apollo/client';

export const TOGGLE_PRECATUR_CHAT_REACTION_MUTATION = gql`
  mutation TogglePrecaturChatReaction($messageId: UUID!, $emoji: String!) {
    togglePrecaturChatReaction(messageId: $messageId, emoji: $emoji)
  }
`;
