import { SnackBarComponentInstanceContext } from '@/ui/feedback/snack-bar-manager/contexts/SnackBarComponentInstanceContext';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { snackBarInternalComponentState } from '@/ui/feedback/snack-bar-manager/states/snackBarInternalComponentState';
import { useAvailableComponentInstanceIdOrThrow } from '@/ui/utilities/state/component-state/hooks/useAvailableComponentInstanceIdOrThrow';
import { useStore } from 'jotai';
import { useCallback } from 'react';
import { isDefined } from 'twenty-shared/utils';

// Acesso à fila de balões do Twenty (cabem 3; o 4º expulsa o mais antigo)
export const usePrecaturNotificationSnackBarQueue = () => {
  const componentInstanceId = useAvailableComponentInstanceIdOrThrow(
    SnackBarComponentInstanceContext,
  );
  const store = useStore();
  const { handleSnackBarClose } = useSnackBar();

  const getSnackBarState = useCallback(
    () =>
      store.get(
        snackBarInternalComponentState.atomFamily({
          instanceId: componentInstanceId,
        }),
      ),
    [componentInstanceId, store],
  );

  // O enqueue do Twenty não devolve o id do balão: acha pela dedupeKey, para
  // o botão "Abrir" fechar o balão na hora
  const closeSnackBarByDedupeKey = useCallback(
    (dedupeKey: string) => {
      const snackBar = getSnackBarState().queue.find(
        (queuedSnackBar) => queuedSnackBar.dedupeKey === dedupeKey,
      );

      if (isDefined(snackBar)) {
        handleSnackBarClose(snackBar.id);
      }
    },
    [getSnackBarState, handleSnackBarClose],
  );

  // Quantos balões ainda cabem sem expulsar outro aviso (ex.: um erro)
  const getFreeSnackBarSlotCount = useCallback(() => {
    const { maxQueue, queue } = getSnackBarState();

    return Math.max(0, maxQueue - queue.length);
  }, [getSnackBarState]);

  return { closeSnackBarByDedupeKey, getFreeSnackBarSlotCount };
};
