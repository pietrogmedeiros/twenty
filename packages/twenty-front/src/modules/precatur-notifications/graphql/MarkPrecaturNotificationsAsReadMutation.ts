import { gql } from '@apollo/client';

// Sem ids: marca todas as da pessoa logada como lidas
export const MARK_PRECATUR_NOTIFICATIONS_AS_READ_MUTATION = gql`
  mutation MarkPrecaturNotificationsAsRead($ids: [UUID!]) {
    markPrecaturNotificationsAsRead(ids: $ids)
  }
`;
