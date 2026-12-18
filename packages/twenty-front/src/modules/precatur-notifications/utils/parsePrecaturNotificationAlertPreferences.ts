import { type PrecaturNotificationAlertPreferences } from '@/precatur-notifications/types/PrecaturNotificationAlertPreferences';
import { isDefined } from 'twenty-shared/utils';

// Lê as preferências de uma pessoa aceitando qualquer coisa guardada no
// navegador (vazio, null, formato velho): o que não servir vira o padrão,
// som ligado e pop-up desligado
export const parsePrecaturNotificationAlertPreferences = (
  storedValue: unknown,
): PrecaturNotificationAlertPreferences => {
  const stored =
    isDefined(storedValue) && typeof storedValue === 'object'
      ? (storedValue as Partial<Record<string, unknown>>)
      : {};

  return {
    isSoundEnabled:
      typeof stored.isSoundEnabled === 'boolean' ? stored.isSoundEnabled : true,
    isDesktopEnabled: stored.isDesktopEnabled === true,
  };
};
