import { isImpersonatingState } from '@/auth/states/isImpersonatingState';
import { usePrecaturNotificationAlertPreferences } from '@/precatur-notifications/hooks/usePrecaturNotificationAlertPreferences';
import {
  playPrecaturNotificationSound,
  unlockPrecaturNotificationSound,
} from '@/precatur-notifications/utils/precaturNotificationSound';
import {
  isPrecaturDesktopNotificationSupported,
  showPrecaturDesktopNotification,
} from '@/precatur-notifications/utils/showPrecaturDesktopNotification';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { styled } from '@linaria/react';
import { useState } from 'react';
import { Toggle } from 'twenty-ui/input';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledSettings = styled.div`
  border-top: 1px solid ${themeCssVariables.border.color.light};
  display: flex;
  flex-direction: column;
  gap: ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
`;

const StyledRow = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
`;

const StyledLabel = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  min-width: 0;
`;

const StyledLabelTitle = styled.span`
  color: ${themeCssVariables.font.color.secondary};
  font-size: ${themeCssVariables.font.size.sm};
`;

const StyledLabelHint = styled.span`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.xs};
`;

const getInitialPermission = (): NotificationPermission =>
  isPrecaturDesktopNotificationSupported() ? Notification.permission : 'denied';

const getDesktopHint = (permission: NotificationPermission) => {
  switch (permission) {
    case 'granted':
      return 'Aparece quando o CRM está em segundo plano';
    case 'denied':
      return 'Bloqueado no navegador: clique no cadeado ao lado do endereço e permita as notificações';
    default:
      return 'O navegador vai pedir permissão uma vez';
  }
};

// Rodapé do sino: som e pop-up do Windows, da pessoa logada
export const PrecaturNotificationAlertSettings = () => {
  const { preferences, updatePreferences } =
    usePrecaturNotificationAlertPreferences();
  const [permission, setPermission] =
    useState<NotificationPermission>(getInitialPermission);
  const isDesktopSupported = isPrecaturDesktopNotificationSupported();
  // Personificando, a preferência seria gravada como da outra pessoa
  const isImpersonating = useAtomStateValue(isImpersonatingState);

  const handleSoundChange = (isSoundEnabled: boolean) => {
    updatePreferences({ isSoundEnabled });

    if (isSoundEnabled) {
      // O clique no botão libera o som; toca uma vez para a pessoa ouvir
      unlockPrecaturNotificationSound()
        .then(() => playPrecaturNotificationSound())
        .catch(() => undefined);
    }
  };

  const handleDesktopChange = async (isDesktopEnabled: boolean) => {
    if (!isDesktopEnabled) {
      updatePreferences({ isDesktopEnabled: false });

      return;
    }

    const nextPermission =
      Notification.permission === 'default'
        ? await Notification.requestPermission()
        : Notification.permission;

    setPermission(nextPermission);

    if (nextPermission !== 'granted') {
      return;
    }

    updatePreferences({ isDesktopEnabled: true });
    showPrecaturDesktopNotification({
      title: 'Pop-up do Windows ligado',
      body: 'Com o CRM em segundo plano, as notificações novas aparecem aqui.',
      tag: 'precatur-notification-desktop-test',
      isSilent: true,
      onClick: () => undefined,
    });
  };

  if (isImpersonating) {
    return null;
  }

  return (
    <StyledSettings>
      <StyledRow>
        <StyledLabel>
          <StyledLabelTitle>Som ao chegar notificação</StyledLabelTitle>
        </StyledLabel>
        <Toggle
          toggleSize="small"
          aria-label="Som ao chegar notificação"
          value={preferences.isSoundEnabled}
          onChange={handleSoundChange}
        />
      </StyledRow>
      {isDesktopSupported && (
        <StyledRow>
          <StyledLabel>
            <StyledLabelTitle>Pop-up do Windows</StyledLabelTitle>
            <StyledLabelHint>{getDesktopHint(permission)}</StyledLabelHint>
          </StyledLabel>
          <Toggle
            toggleSize="small"
            aria-label="Pop-up do Windows"
            value={preferences.isDesktopEnabled && permission === 'granted'}
            disabled={permission === 'denied'}
            onChange={(isDesktopEnabled) => {
              handleDesktopChange(isDesktopEnabled).catch(() => undefined);
            }}
          />
        </StyledRow>
      )}
    </StyledSettings>
  );
};
