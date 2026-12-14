import { gql } from '@apollo/client';

// O sino lê pela consulta própria do servidor (só as da pessoa logada); o
// objeto `notificacao` não tem leitura para os perfis de usuário
export const PRECATUR_NOTIFICATIONS_QUERY = gql`
  query PrecaturNotifications {
    precaturNotifications {
      enabled
      unreadCount
      items {
        id
        titulo
        tipo
        texto
        caminho
        autorNome
        lidaEm
        createdAt
      }
    }
  }
`;
