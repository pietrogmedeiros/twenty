import { useObjectMetadataItems } from '@/object-metadata/hooks/useObjectMetadataItems';
import { PRECATUR_NOTIFICATION_OBJECT_NAME } from '@/precatur-notifications/constants/PrecaturNotificationObjectName';

// O sino só existe nos workspaces onde o criar-chat.mjs já criou o objeto
export const useIsPrecaturNotificationsEnabled = () => {
  const { objectMetadataItems } = useObjectMetadataItems();

  return objectMetadataItems.some(
    (objectMetadataItem) =>
      objectMetadataItem.nameSingular === PRECATUR_NOTIFICATION_OBJECT_NAME &&
      objectMetadataItem.isActive,
  );
};
