import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

// O sino só existe no menu principal (não em Configurações, com pasta aberta
// ou em tela cheia): sem ele, "Ver notificações" não tem o que abrir
export const isPrecaturNotificationBellMountedState = createAtomState<boolean>({
  key: 'isPrecaturNotificationBellMountedState',
  defaultValue: false,
});
