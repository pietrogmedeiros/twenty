import { type PrecaturNotification } from '@/precatur-notifications/types/PrecaturNotification';
import { selectPrecaturNotificationsToAlert } from '@/precatur-notifications/utils/selectPrecaturNotificationsToAlert';
import { isDefined } from 'twenty-shared/utils';

const ALERTED_IDS_STORAGE_KEY_PREFIX = 'precaturNotificationAlertedIds:';
const ALERTED_IDS_STORAGE_LIMIT = 300;
const ALERT_LOCK_NAME = 'precatur-notification-alert';

// Reserva quando o navegador não deixa gravar (modo anônimo cheio etc.)
const alertedIdsInMemory = new Set<string>();

const readStoredAlertedIds = (storageKey: string): string[] => {
  try {
    const rawValue = window.localStorage.getItem(storageKey);
    const parsedValue: unknown = isDefined(rawValue)
      ? JSON.parse(rawValue)
      : [];

    return Array.isArray(parsedValue)
      ? parsedValue.filter(
          (value): value is string => typeof value === 'string',
        )
      : [];
  } catch {
    return [];
  }
};

const writeStoredAlertedIds = (storageKey: string, ids: string[]) => {
  try {
    window.localStorage.setItem(
      storageKey,
      JSON.stringify(ids.slice(-ALERTED_IDS_STORAGE_LIMIT)),
    );
  } catch {
    // Sem gravação, vale a reserva em memória (só esta aba)
  }
};

type ClaimArgs = {
  workspaceMemberId: string;
  notifications: PrecaturNotification[];
  nowInMs: number;
  minAgeInMs?: number;
};

const claimSynchronously = ({
  workspaceMemberId,
  notifications,
  nowInMs,
  minAgeInMs,
}: ClaimArgs): PrecaturNotification[] => {
  const storageKey = `${ALERTED_IDS_STORAGE_KEY_PREFIX}${workspaceMemberId}`;
  const storedAlertedIds = readStoredAlertedIds(storageKey);
  const notificationsToAlert = selectPrecaturNotificationsToAlert({
    notifications,
    alertedIds: new Set([...storedAlertedIds, ...alertedIdsInMemory]),
    nowInMs,
    minAgeInMs,
  });

  if (notificationsToAlert.length === 0) {
    return [];
  }

  const claimedIds = notificationsToAlert.map(({ id }) => id);

  claimedIds.forEach((id) => alertedIdsInMemory.add(id));
  writeStoredAlertedIds(storageKey, [...storedAlertedIds, ...claimedIds]);

  return notificationsToAlert;
};

// Com o CRM aberto em várias abas, só a primeira que pegar a notificação
// avisa (o lock do navegador evita duas abas lendo e gravando ao mesmo tempo)
export const claimPrecaturNotificationsToAlert = async (
  args: ClaimArgs,
): Promise<PrecaturNotification[]> => {
  if (typeof navigator !== 'undefined' && isDefined(navigator.locks)) {
    return navigator.locks.request(ALERT_LOCK_NAME, () =>
      claimSynchronously(args),
    );
  }

  return claimSynchronously(args);
};
