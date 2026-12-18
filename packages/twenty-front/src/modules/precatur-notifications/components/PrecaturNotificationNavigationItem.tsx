import { PrecaturNotificationBellMountedEffect } from '@/precatur-notifications/components/PrecaturNotificationBellMountedEffect';
import { PrecaturNotificationPanel } from '@/precatur-notifications/components/PrecaturNotificationPanel';
import { PRECATUR_NOTIFICATIONS_DROPDOWN_ID } from '@/precatur-notifications/constants/PrecaturNotificationsDropdownId';
import { usePrecaturNotifications } from '@/precatur-notifications/hooks/usePrecaturNotifications';
import { type PrecaturNotification } from '@/precatur-notifications/types/PrecaturNotification';
import { isSafePrecaturNotificationPath } from '@/precatur-notifications/utils/isSafePrecaturNotificationPath';
import { Dropdown } from '@/ui/layout/dropdown/components/Dropdown';
import { DropdownContent } from '@/ui/layout/dropdown/components/DropdownContent';
import { useCloseDropdown } from '@/ui/layout/dropdown/hooks/useCloseDropdown';
import { NavigationDrawerItem } from '@/ui/navigation/navigation-drawer/components/NavigationDrawerItem';
import { styled } from '@linaria/react';
import { useNavigate } from 'react-router-dom';
import { isDefined } from 'twenty-shared/utils';
import { IconBell } from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const PANEL_WIDTH_IN_PIXELS = 380;

const StyledUnreadBadge = styled.span`
  background: ${themeCssVariables.color.red};
  border-radius: ${themeCssVariables.border.radius.pill};
  color: ${themeCssVariables.font.color.inverted};
  font-size: ${themeCssVariables.font.size.xs};
  font-weight: ${themeCssVariables.font.weight.medium};
  line-height: 16px;
  min-width: 16px;
  padding: 0 ${themeCssVariables.spacing[1]};
  text-align: center;
`;

// O sino (como no Bitrix): menção, resposta, tarefa e card atribuído. Fica
// escondido onde o sino não foi instalado (a consulta responde enabled=false).
export const PrecaturNotificationNavigationItem = () => {
  const { isEnabled, notifications, unreadCount, markAsRead } =
    usePrecaturNotifications();
  const navigate = useNavigate();
  const { closeDropdown } = useCloseDropdown();

  if (!isEnabled) {
    return null;
  }

  const handleOpen = (notification: PrecaturNotification) => {
    if (!isDefined(notification.lidaEm)) {
      // Falha ao marcar só deixa o aviso aceso; não impede abrir
      markAsRead([notification.id]).catch(() => undefined);
    }

    closeDropdown(PRECATUR_NOTIFICATIONS_DROPDOWN_ID);

    if (isSafePrecaturNotificationPath(notification.caminho)) {
      navigate(notification.caminho);
    }
  };

  return (
    <>
      <PrecaturNotificationBellMountedEffect />
      <Dropdown
        dropdownId={PRECATUR_NOTIFICATIONS_DROPDOWN_ID}
        dropdownPlacement="right-start"
        clickableComponent={
          <NavigationDrawerItem
            label="Notificações"
            Icon={IconBell}
            alwaysShowRightOptions={unreadCount > 0}
            rightOptions={
              unreadCount > 0 ? (
                <StyledUnreadBadge>
                  {unreadCount > 99 ? '99+' : unreadCount}
                </StyledUnreadBadge>
              ) : undefined
            }
          />
        }
        dropdownComponents={
          <DropdownContent widthInPixels={PANEL_WIDTH_IN_PIXELS}>
            <PrecaturNotificationPanel
              notifications={notifications}
              unreadCount={unreadCount}
              onOpen={handleOpen}
              onMarkAllAsRead={() => {
                markAsRead(null).catch(() => undefined);
              }}
            />
          </DropdownContent>
        }
      />
    </>
  );
};
