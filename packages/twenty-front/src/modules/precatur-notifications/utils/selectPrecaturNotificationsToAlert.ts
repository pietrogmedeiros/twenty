import { PRECATUR_NOTIFICATION_ALERT_WINDOW_IN_MS } from '@/precatur-notifications/constants/PrecaturNotificationAlertWindowInMs';
import { type PrecaturNotification } from '@/precatur-notifications/types/PrecaturNotification';
import { isDefined } from 'twenty-shared/utils';

// O que merece aviso: não lida, ainda não avisada (em nenhuma aba) e criada
// há pouco. Data no futuro (relógio do computador atrasado) também avisa.
// `minAgeInMs` deixa as muito novas para outra aba (ver HiddenTabGrace).
export const selectPrecaturNotificationsToAlert = ({
  notifications,
  alertedIds,
  nowInMs,
  minAgeInMs = 0,
}: {
  notifications: PrecaturNotification[];
  alertedIds: Set<string>;
  nowInMs: number;
  minAgeInMs?: number;
}): PrecaturNotification[] =>
  notifications
    .filter((notification) => {
      if (isDefined(notification.lidaEm) || alertedIds.has(notification.id)) {
        return false;
      }

      const createdAtInMs = Date.parse(notification.createdAt);

      if (Number.isNaN(createdAtInMs)) {
        return false;
      }

      const ageInMs = nowInMs - createdAtInMs;

      return (
        ageInMs <= PRECATUR_NOTIFICATION_ALERT_WINDOW_IN_MS &&
        (minAgeInMs <= 0 || ageInMs >= minAgeInMs)
      );
    })
    .sort(
      (first, second) =>
        Date.parse(first.createdAt) - Date.parse(second.createdAt),
    );
