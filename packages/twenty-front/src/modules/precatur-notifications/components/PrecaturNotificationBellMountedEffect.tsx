import { isPrecaturNotificationBellMountedState } from '@/precatur-notifications/states/isPrecaturNotificationBellMountedState';
import { useSetAtomState } from '@/ui/utilities/state/jotai/hooks/useSetAtomState';
import { useEffect } from 'react';

// Fica dentro do sino: avisa o vigia que o painel pode ser aberto
export const PrecaturNotificationBellMountedEffect = () => {
  const setIsPrecaturNotificationBellMounted = useSetAtomState(
    isPrecaturNotificationBellMountedState,
  );

  useEffect(() => {
    setIsPrecaturNotificationBellMounted(true);

    return () => {
      setIsPrecaturNotificationBellMounted(false);
    };
  }, [setIsPrecaturNotificationBellMounted]);

  return null;
};
