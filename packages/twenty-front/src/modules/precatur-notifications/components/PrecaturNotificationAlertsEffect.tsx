import { currentWorkspaceMemberState } from '@/auth/states/currentWorkspaceMemberState';
import { isImpersonatingState } from '@/auth/states/isImpersonatingState';
import { PRECATUR_NOTIFICATION_ALERT_CHECK_INTERVAL_IN_MS } from '@/precatur-notifications/constants/PrecaturNotificationAlertCheckIntervalInMs';
import { PRECATUR_NOTIFICATION_ALERT_DURATION_IN_MS } from '@/precatur-notifications/constants/PrecaturNotificationAlertDurationInMs';
import { PRECATUR_NOTIFICATION_ALERT_GROUP_THRESHOLD } from '@/precatur-notifications/constants/PrecaturNotificationAlertGroupThreshold';
import { PRECATUR_NOTIFICATION_ALERT_HIDDEN_TAB_GRACE_IN_MS } from '@/precatur-notifications/constants/PrecaturNotificationAlertHiddenTabGraceInMs';
import { PRECATUR_NOTIFICATION_ALERT_WINDOW_IN_MS } from '@/precatur-notifications/constants/PrecaturNotificationAlertWindowInMs';
import { PRECATUR_NOTIFICATIONS_DROPDOWN_ID } from '@/precatur-notifications/constants/PrecaturNotificationsDropdownId';
import { usePrecaturNotificationSnackBarQueue } from '@/precatur-notifications/hooks/usePrecaturNotificationSnackBarQueue';
import { usePrecaturNotificationAlertPreferences } from '@/precatur-notifications/hooks/usePrecaturNotificationAlertPreferences';
import { usePrecaturNotifications } from '@/precatur-notifications/hooks/usePrecaturNotifications';
import { isPrecaturNotificationBellMountedState } from '@/precatur-notifications/states/isPrecaturNotificationBellMountedState';
import { type PrecaturNotification } from '@/precatur-notifications/types/PrecaturNotification';
import { claimPrecaturNotificationsToAlert } from '@/precatur-notifications/utils/claimPrecaturNotificationsToAlert';
import { getPrecaturNotificationIcon } from '@/precatur-notifications/utils/getPrecaturNotificationIcon';
import { isSafePrecaturNotificationPath } from '@/precatur-notifications/utils/isSafePrecaturNotificationPath';
import {
  playPrecaturNotificationSound,
  unlockPrecaturNotificationSound,
} from '@/precatur-notifications/utils/precaturNotificationSound';
import {
  closeAllPrecaturDesktopNotifications,
  showPrecaturDesktopNotification,
} from '@/precatur-notifications/utils/showPrecaturDesktopNotification';
import {
  hasOtherVisiblePrecaturNotificationTab,
  writePrecaturNotificationVisibleTabHeartbeat,
} from '@/precatur-notifications/utils/precaturNotificationVisibleTabHeartbeat';
import { summarizePrecaturNotificationTitles } from '@/precatur-notifications/utils/summarizePrecaturNotificationTitles';
import { truncatePrecaturNotificationText } from '@/precatur-notifications/utils/truncatePrecaturNotificationText';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { useOpenDropdown } from '@/ui/layout/dropdown/hooks/useOpenDropdown';
import { useIsMobile } from '@/ui/utilities/responsive/hooks/useIsMobile';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { useStore } from 'jotai';
import { useCallback, useContext, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { isDefined } from 'twenty-shared/utils';
import { IconBell } from 'twenty-ui/icon';
import { ThemeContext } from 'twenty-ui/theme-constants';

const PENDING_BALLOONS_LIMIT = 20;

const getNotificationTitle = (notification: PrecaturNotification) =>
  notification.titulo ?? 'Nova notificação';

const getGroupTitle = (count: number) => `${count} notificações novas`;

const isPageVisible = () => document.visibilityState === 'visible';

// Montado uma vez no layout. É quem consulta o sino a cada 30 s e, quando
// chega notificação nova: toca o "plim", mostra o balão no canto (CRM na
// frente) ou o pop-up do Windows (CRM em segundo plano, se ligado).
export const PrecaturNotificationAlertsEffect = () => {
  const currentWorkspaceMember = useAtomStateValue(currentWorkspaceMemberState);
  const workspaceMemberId = currentWorkspaceMember?.id;
  // Admin personificando alguém não recebe os avisos da pessoa
  const isImpersonating = useAtomStateValue(isImpersonatingState);
  const {
    isEnabled,
    notifications,
    markAsRead,
    refetch: refetchNotifications,
  } = usePrecaturNotifications({
    shouldPoll: true,
    skip: !isDefined(workspaceMemberId),
  });
  // Quem é a pessoa da lista. Se mudar sem recarregar a página (fim de
  // personificação feito em outra aba), o cache ainda tem a lista da outra
  // pessoa: só volta a avisar depois de buscar a lista nova
  const alertIdentity = `${workspaceMemberId ?? ''}:${isImpersonating}`;
  const [confirmedAlertIdentity, setConfirmedAlertIdentity] =
    useState(alertIdentity);
  const { preferences } = usePrecaturNotificationAlertPreferences();
  const { enqueueInfoSnackBar } = useSnackBar();
  const { closeSnackBarByDedupeKey: closeSnackBar, getFreeSnackBarSlotCount } =
    usePrecaturNotificationSnackBarQueue();
  const { openDropdown } = useOpenDropdown();
  const navigate = useNavigate();
  const store = useStore();
  const { theme } = useContext(ThemeContext);
  const isMobile = useIsMobile();
  // Muda a cada 15 s e quando a aba volta a ficar visível: faz o vigia
  // conferir de novo mesmo sem a lista do sino mudar
  const [alertCheckTick, setAlertCheckTick] = useState(0);
  // Balões que chegaram com a aba escondida e sem pop-up: aparecem ao voltar
  const [pendingBalloons, setPendingBalloons] = useState<
    PrecaturNotification[]
  >([]);

  const openNotification = useCallback(
    (notification: PrecaturNotification) => {
      if (!isDefined(notification.lidaEm)) {
        markAsRead([notification.id]).catch(() => undefined);
      }

      if (isSafePrecaturNotificationPath(notification.caminho)) {
        navigate(notification.caminho);
      }
    },
    [markAsRead, navigate],
  );

  // Lido na hora do clique: o sino some em Configurações, com pasta aberta
  // no menu e em tela cheia (e no celular fica no menu fechado); aí não
  // abre nada (nem prende os atalhos)
  const isBellMounted = useCallback(
    () => !isMobile && store.get(isPrecaturNotificationBellMountedState.atom),
    [isMobile, store],
  );

  const openNotificationsPanel = useCallback(() => {
    if (!isBellMounted()) {
      return;
    }

    openDropdown({
      dropdownComponentInstanceIdFromProps: PRECATUR_NOTIFICATIONS_DROPDOWN_ID,
    });
  }, [isBellMounted, openDropdown]);

  const showBalloons = useCallback(
    (notificationsToShow: PrecaturNotification[]) => {
      if (notificationsToShow.length === 0) {
        return;
      }

      const iconSize = theme.icon.size.md;
      const iconColor = theme.snackBar.info.color;

      // Agrupa a partir de 3, ou antes se não couberem na fila de balões
      // (senão expulsariam outro aviso da tela, como um erro ainda não lido)
      if (
        notificationsToShow.length >=
          PRECATUR_NOTIFICATION_ALERT_GROUP_THRESHOLD ||
        (notificationsToShow.length > 1 &&
          notificationsToShow.length > getFreeSnackBarSlotCount())
      ) {
        const lastNotification =
          notificationsToShow[notificationsToShow.length - 1];
        const dedupeKey = `precatur-notification-group-${lastNotification.id}`;

        enqueueInfoSnackBar({
          message: getGroupTitle(notificationsToShow.length),
          options: {
            dedupeKey,
            duration: PRECATUR_NOTIFICATION_ALERT_DURATION_IN_MS,
            icon: <IconBell size={iconSize} color={iconColor} />,
            detailedMessage: truncatePrecaturNotificationText(
              summarizePrecaturNotificationTitles(notificationsToShow, 2).join(
                ' · ',
              ),
            ),
            ...(isBellMounted()
              ? {
                  buttonLabel: 'Ver notificações',
                  buttonOnClick: () => {
                    closeSnackBar(dedupeKey);
                    openNotificationsPanel();
                  },
                }
              : {}),
          },
        });

        return;
      }

      notificationsToShow.forEach((notification) => {
        const dedupeKey = `precatur-notification-${notification.id}`;
        const NotificationIcon = getPrecaturNotificationIcon(notification.tipo);
        const detailedMessage = truncatePrecaturNotificationText(
          notification.texto,
        );

        enqueueInfoSnackBar({
          message: getNotificationTitle(notification),
          options: {
            dedupeKey,
            duration: PRECATUR_NOTIFICATION_ALERT_DURATION_IN_MS,
            icon: <NotificationIcon size={iconSize} color={iconColor} />,
            detailedMessage:
              detailedMessage.length > 0 ? detailedMessage : undefined,
            buttonLabel: isSafePrecaturNotificationPath(notification.caminho)
              ? 'Abrir'
              : 'Marcar como lida',
            buttonOnClick: () => {
              closeSnackBar(dedupeKey);
              openNotification(notification);
            },
          },
        });
      });
    },
    [
      closeSnackBar,
      enqueueInfoSnackBar,
      getFreeSnackBarSlotCount,
      isBellMounted,
      openNotification,
      openNotificationsPanel,
      theme,
    ],
  );

  // Devolve as que não deu para mostrar como pop-up (viram balão)
  const showDesktopNotifications = useCallback(
    (
      notificationsToShow: PrecaturNotification[],
      isSilent: boolean,
    ): PrecaturNotification[] => {
      if (
        notificationsToShow.length >=
        PRECATUR_NOTIFICATION_ALERT_GROUP_THRESHOLD
      ) {
        const lastNotification =
          notificationsToShow[notificationsToShow.length - 1];
        const isShown = showPrecaturDesktopNotification({
          title: getGroupTitle(notificationsToShow.length),
          body: summarizePrecaturNotificationTitles(
            notificationsToShow,
            3,
          ).join('\n'),
          tag: `precatur-notification-group-${lastNotification.id}`,
          isSilent,
          onClick: openNotificationsPanel,
        });

        return isShown ? [] : notificationsToShow;
      }

      return notificationsToShow.filter(
        (notification) =>
          !showPrecaturDesktopNotification({
            title: getNotificationTitle(notification),
            body: truncatePrecaturNotificationText(notification.texto),
            tag: `precatur-notification-${notification.id}`,
            isSilent,
            onClick: () => openNotification(notification),
          }),
      );
    },
    [openNotification, openNotificationsPanel],
  );

  const deliverAlerts = useCallback(
    (notificationsToAlert: PrecaturNotification[]) => {
      const isSoundPlayed =
        preferences.isSoundEnabled && playPrecaturNotificationSound();
      const isPageFocused = isPageVisible() && document.hasFocus();
      let notificationsForBalloons = notificationsToAlert;

      if (!isPageFocused && preferences.isDesktopEnabled) {
        // Sem o nosso "plim" (som desligado ou ainda bloqueado), o pop-up
        // usa o som do Windows só se a pessoa quer som
        const isSilent = !preferences.isSoundEnabled || isSoundPlayed;

        notificationsForBalloons = showDesktopNotifications(
          notificationsToAlert,
          isSilent,
        );
      }

      if (notificationsForBalloons.length === 0) {
        return;
      }

      if (isPageVisible()) {
        showBalloons(notificationsForBalloons);

        return;
      }

      setPendingBalloons((previous) =>
        [...previous, ...notificationsForBalloons].slice(
          -PENDING_BALLOONS_LIMIT,
        ),
      );
    },
    [
      preferences.isDesktopEnabled,
      preferences.isSoundEnabled,
      showBalloons,
      showDesktopNotifications,
    ],
  );

  useEffect(() => {
    if (
      !isEnabled ||
      isImpersonating ||
      !isDefined(workspaceMemberId) ||
      alertIdentity !== confirmedAlertIdentity
    ) {
      return;
    }

    const nowInMs = Date.now();
    const isVisible = isPageVisible();

    // Mesmo sem nenhuma notificação: a aba da frente sempre dá sinal de vida
    if (isVisible) {
      writePrecaturNotificationVisibleTabHeartbeat(workspaceMemberId, nowInMs);
    }

    if (notifications.length === 0) {
      return;
    }

    // Com outra aba do CRM na frente, a escondida deixa as recém-chegadas
    // para ela (balão na tela certa); sozinha, avisa na hora
    const shouldLeaveToVisibleTab =
      !isVisible &&
      hasOtherVisiblePrecaturNotificationTab(workspaceMemberId, nowInMs);

    claimPrecaturNotificationsToAlert({
      workspaceMemberId,
      notifications,
      nowInMs,
      minAgeInMs: shouldLeaveToVisibleTab
        ? PRECATUR_NOTIFICATION_ALERT_HIDDEN_TAB_GRACE_IN_MS
        : 0,
    })
      .then((notificationsToAlert) => {
        if (notificationsToAlert.length > 0) {
          deliverAlerts(notificationsToAlert);
        }
      })
      .catch(() => undefined);
  }, [
    alertCheckTick,
    alertIdentity,
    confirmedAlertIdentity,
    deliverAlerts,
    isEnabled,
    isImpersonating,
    notifications,
    workspaceMemberId,
  ]);

  useEffect(() => {
    if (alertIdentity === confirmedAlertIdentity) {
      return;
    }

    refetchNotifications()
      .catch(() => undefined)
      .finally(() => {
        setConfirmedAlertIdentity(alertIdentity);
      });
  }, [alertIdentity, confirmedAlertIdentity, refetchNotifications]);

  useEffect(() => {
    const intervalId = window.setInterval(() => {
      setAlertCheckTick((previous) => previous + 1);
    }, PRECATUR_NOTIFICATION_ALERT_CHECK_INTERVAL_IN_MS);

    return () => {
      window.clearInterval(intervalId);
    };
  }, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (!isPageVisible()) {
        return;
      }

      // Voltou para a frente: confere já (e renova o "sinal de vida")
      setAlertCheckTick((previous) => previous + 1);

      if (pendingBalloons.length === 0) {
        return;
      }

      // Só o que ainda está sem ler (pode ter sido lido em outra aba) e
      // ainda é recente: ao voltar horas depois, fica só no sino
      const nowInMs = Date.now();
      const unreadIds = new Set(
        notifications
          .filter((notification) => !isDefined(notification.lidaEm))
          .map(({ id }) => id),
      );

      setPendingBalloons([]);
      showBalloons(
        pendingBalloons.filter(
          ({ id, createdAt }) =>
            unreadIds.has(id) &&
            nowInMs - Date.parse(createdAt) <=
              PRECATUR_NOTIFICATION_ALERT_WINDOW_IN_MS,
        ),
      );
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
    };
  }, [notifications, pendingBalloons, showBalloons]);

  useEffect(() => {
    if (!preferences.isSoundEnabled) {
      return;
    }

    // O Chrome só toca som depois de um clique ou tecla na página
    const handleUserGesture = () => {
      unlockPrecaturNotificationSound().catch(() => undefined);
    };

    window.addEventListener('pointerdown', handleUserGesture, true);
    window.addEventListener('keydown', handleUserGesture, true);

    return () => {
      window.removeEventListener('pointerdown', handleUserGesture, true);
      window.removeEventListener('keydown', handleUserGesture, true);
    };
  }, [preferences.isSoundEnabled]);

  useEffect(() => {
    // Logout, troca de conta ou aba fechada: tira os pop-ups da central do
    // Windows (o conteúdo é de cliente)
    window.addEventListener('pagehide', closeAllPrecaturDesktopNotifications);

    return () => {
      window.removeEventListener(
        'pagehide',
        closeAllPrecaturDesktopNotifications,
      );
      closeAllPrecaturDesktopNotifications();
    };
  }, []);

  return null;
};
