import { currentWorkspaceMemberState } from '@/auth/states/currentWorkspaceMemberState';
import { useListenToObjectRecordOperationBrowserEvent } from '@/browser-event/hooks/useListenToObjectRecordOperationBrowserEvent';
import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { useFindManyRecords } from '@/object-record/hooks/useFindManyRecords';
import { useUpdateOneRecord } from '@/object-record/hooks/useUpdateOneRecord';
import { PRECATUR_NOTIFICATION_LIST_LIMIT } from '@/precatur-notifications/constants/PrecaturNotificationListLimit';
import { PRECATUR_NOTIFICATION_OBJECT_NAME } from '@/precatur-notifications/constants/PrecaturNotificationObjectName';
import { PRECATUR_NOTIFICATION_RECORD_GQL_FIELDS } from '@/precatur-notifications/constants/PrecaturNotificationRecordGqlFields';
import { type PrecaturNotification } from '@/precatur-notifications/types/PrecaturNotification';
import { useListenToEventsForQuery } from '@/sse-db-event/hooks/useListenToEventsForQuery';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { useCallback, useMemo } from 'react';
import { isDefined } from 'twenty-shared/utils';

export const usePrecaturNotifications = ({ queryId }: { queryId: string }) => {
  const currentWorkspaceMember = useAtomStateValue(currentWorkspaceMemberState);
  const currentWorkspaceMemberId = currentWorkspaceMember?.id;

  const { objectMetadataItem } = useObjectMetadataItem({
    objectNameSingular: PRECATUR_NOTIFICATION_OBJECT_NAME,
  });

  // O servidor já devolve só as minhas; o filtro aqui deixa o cache e o
  // tempo real certos para a mesma consulta
  const filter = useMemo(
    () => ({ destinatarioId: { eq: currentWorkspaceMemberId } }),
    [currentWorkspaceMemberId],
  );

  const { records, refetch } = useFindManyRecords<PrecaturNotification>({
    objectNameSingular: PRECATUR_NOTIFICATION_OBJECT_NAME,
    filter,
    orderBy: [{ createdAt: 'DescNullsLast' }],
    limit: PRECATUR_NOTIFICATION_LIST_LIMIT,
    recordGqlFields: PRECATUR_NOTIFICATION_RECORD_GQL_FIELDS,
    skip: !isDefined(currentWorkspaceMemberId),
    fetchPolicy: 'cache-and-network',
  });

  const operationSignature = useMemo(
    () => ({
      objectNameSingular: PRECATUR_NOTIFICATION_OBJECT_NAME,
      variables: { filter },
    }),
    [filter],
  );

  // Aviso novo chega na hora (o sino acende sem recarregar a página)
  useListenToEventsForQuery({ queryId, operationSignature });

  useListenToObjectRecordOperationBrowserEvent({
    objectMetadataItemId: objectMetadataItem.id,
    onObjectRecordOperationBrowserEvent: () => {
      void refetch();
    },
  });

  const { updateOneRecord } = useUpdateOneRecord();

  const markAsRead = useCallback(
    async (notificationId: string) => {
      await updateOneRecord<PrecaturNotification>({
        objectNameSingular: PRECATUR_NOTIFICATION_OBJECT_NAME,
        idToUpdate: notificationId,
        updateOneRecordInput: { lidaEm: new Date().toISOString() },
        recordGqlFields: PRECATUR_NOTIFICATION_RECORD_GQL_FIELDS,
      });
    },
    [updateOneRecord],
  );

  const unreadNotifications = useMemo(
    () => records.filter((notification) => !isDefined(notification.lidaEm)),
    [records],
  );

  const markAllAsRead = useCallback(async () => {
    await Promise.all(
      unreadNotifications.map((notification) => markAsRead(notification.id)),
    );
  }, [markAsRead, unreadNotifications]);

  return {
    notifications: records,
    unreadCount: unreadNotifications.length,
    markAsRead,
    markAllAsRead,
  };
};
