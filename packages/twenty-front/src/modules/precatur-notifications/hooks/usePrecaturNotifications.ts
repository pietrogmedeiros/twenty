import { useApolloCoreClient } from '@/object-metadata/hooks/useApolloCoreClient';
import { PRECATUR_NOTIFICATION_POLL_INTERVAL_IN_MS } from '@/precatur-notifications/constants/PrecaturNotificationPollIntervalInMs';
import { MARK_PRECATUR_NOTIFICATIONS_AS_READ_MUTATION } from '@/precatur-notifications/graphql/MarkPrecaturNotificationsAsReadMutation';
import { PRECATUR_NOTIFICATIONS_QUERY } from '@/precatur-notifications/graphql/PrecaturNotificationsQuery';
import { type PrecaturNotificationsResult } from '@/precatur-notifications/types/PrecaturNotification';
import { useMutation, useQuery } from '@apollo/client/react';
import { useCallback } from 'react';

export const usePrecaturNotifications = () => {
  // A consulta do sino está no esquema "core" (o mesmo do calendário)
  const apolloCoreClient = useApolloCoreClient();
  const { data, refetch } = useQuery<PrecaturNotificationsResult>(
    PRECATUR_NOTIFICATIONS_QUERY,
    {
      client: apolloCoreClient,
      pollInterval: PRECATUR_NOTIFICATION_POLL_INTERVAL_IN_MS,
      fetchPolicy: 'cache-and-network',
      // Servidor sem o sino (ou erro): o menu só não mostra o item
      errorPolicy: 'all',
    },
  );
  const [markAsReadMutation] = useMutation(
    MARK_PRECATUR_NOTIFICATIONS_AS_READ_MUTATION,
    { client: apolloCoreClient },
  );

  const markAsRead = useCallback(
    async (ids: string[] | null) => {
      await markAsReadMutation({ variables: { ids } });
      await refetch();
    },
    [markAsReadMutation, refetch],
  );

  const result = data?.precaturNotifications;

  return {
    isEnabled: result?.enabled === true,
    notifications: result?.items ?? [],
    unreadCount: result?.unreadCount ?? 0,
    markAsRead,
  };
};
