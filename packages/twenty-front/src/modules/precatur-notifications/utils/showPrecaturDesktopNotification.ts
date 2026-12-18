const DESKTOP_NOTIFICATION_ICON =
  '/images/icons/android/android-launchericon-192-192.png';

// Guarda os pop-ups abertos: sem referência, o Chrome pode descartar o objeto
// e o clique deixa de funcionar; e ao sair do CRM (logout, fechar a aba) eles
// são fechados, para não ficarem na central do Windows
const openDesktopNotifications = new Set<Notification>();

// No celular o navegador diz que tem Notification, mas não mostra o pop-up
// (Chrome do Android exige service worker): lá fica só o balão
const isMobileBrowser = () =>
  /Android|iPhone|iPad|iPod/i.test(window.navigator.userAgent);

export const isPrecaturDesktopNotificationSupported = () =>
  typeof window !== 'undefined' &&
  'Notification' in window &&
  !isMobileBrowser();

export const closeAllPrecaturDesktopNotifications = () => {
  openDesktopNotifications.forEach((notification) => notification.close());
  openDesktopNotifications.clear();
};

// Pop-up do Windows (ou do sistema do computador). Devolve false quando não
// deu para mostrar (sem permissão, ou Chrome do celular, que não aceita
// pop-up sem service worker); aí quem chamou mostra o balão.
export const showPrecaturDesktopNotification = ({
  title,
  body,
  tag,
  isSilent,
  onClick,
}: {
  title: string;
  body: string;
  tag: string;
  isSilent: boolean;
  onClick: () => void;
}): boolean => {
  if (
    !isPrecaturDesktopNotificationSupported() ||
    Notification.permission !== 'granted'
  ) {
    return false;
  }

  try {
    const notification = new Notification(title, {
      body,
      // Mesma tag em duas abas = um pop-up só
      tag,
      icon: DESKTOP_NOTIFICATION_ICON,
      silent: isSilent,
    });

    openDesktopNotifications.add(notification);
    notification.onclose = () => {
      openDesktopNotifications.delete(notification);
    };
    notification.onclick = () => {
      window.focus();
      notification.close();
      openDesktopNotifications.delete(notification);
      onClick();
    };

    return true;
  } catch {
    return false;
  }
};
