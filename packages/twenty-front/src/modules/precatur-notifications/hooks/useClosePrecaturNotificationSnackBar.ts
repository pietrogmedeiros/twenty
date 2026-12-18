import { SnackBarComponentInstanceContext } from '@/ui/feedback/snack-bar-manager/contexts/SnackBarComponentInstanceContext';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { snackBarInternalComponentState } from '@/ui/feedback/snack-bar-manager/states/snackBarInternalComponentState';
import { useAvailableComponentInstanceIdOrThrow } from '@/ui/utilities/state/component-state/hooks/useAvailableComponentInstanceIdOrThrow';
import { useStore } from 'jotai';
import { useCallback } from 'react';
import { isDefined } from 'twenty-shared/utils';

// O enqueue do Twenty não devolve o id do balão: acha pela dedupeKey, para o
// botão "Abrir" fechar o balão na hora
export const useClosePrecaturNotificationSnackBar = () => {
  const componentInstanceId = useAvailableComponentInstanceIdOrThrow(
    SnackBarComponentInstanceContext,
  );
  const store = useStore();
  const { handleSnackBarClose } = useSnackBar();

  return useCallback(
    (dedupeKey: string) => {
      const snackBar = store
        .get(
          snackBarInternalComponentState.atomFamily({
            instanceId: componentInstanceId,
          }),
        )
        .queue.find((queuedSnackBar) => queuedSnackBar.dedupeKey === dedupeKey);

      if (isDefined(snackBar)) {
        handleSnackBarClose(snackBar.id);
      }
    },
    [componentInstanceId, handleSnackBarClose, store],
  );
};
