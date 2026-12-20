import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

// Preferências de aviso por pessoa (id do membro → preferências), guardadas
// no navegador: num computador compartilhado, cada um tem as suas
export const precaturNotificationAlertPreferencesState = createAtomState<
  Record<string, unknown>
>({
  key: 'precaturNotificationAlertPreferencesByMember',
  defaultValue: {},
  useLocalStorage: true,
  localStorageOptions: { getOnInit: true },
  validateInitFn: (payload) =>
    typeof payload === 'object' && !Array.isArray(payload),
});
