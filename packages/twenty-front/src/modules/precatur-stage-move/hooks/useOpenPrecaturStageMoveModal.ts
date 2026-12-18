import { PRECATUR_STAGE_MOVE_MODAL_ID } from '@/precatur-stage-move/constants/PrecaturStageMoveModalId';
import { useFetchPrecaturStageMoveCheck } from '@/precatur-stage-move/hooks/useFetchPrecaturStageMoveCheck';
import { precaturStageMoveRequestState } from '@/precatur-stage-move/states/precaturStageMoveRequestState';
import { isPrecaturStageRuleMissingFieldsError } from '@/precatur-stage-move/utils/isPrecaturStageRuleMissingFieldsError';
import { useModal } from '@/ui/layout/modal/hooks/useModal';
import { useStore } from 'jotai';
import { useCallback } from 'react';
import { isDefined } from 'twenty-shared/utils';

// Precatur: quando o servidor recusa a mudança de etapa por campos
// obrigatórios, abre o pop-up que pede cada item e, preenchido, conclui a
// mudança. Devolve false quando não abriu (outra recusa, pop-up já aberto,
// nada a pedir ou falha na consulta): quem chamou mostra o erro como antes.
export const useOpenPrecaturStageMoveModal = () => {
  const store = useStore();
  const { openModal } = useModal();
  const { fetchPrecaturStageMoveCheck } = useFetchPrecaturStageMoveCheck();

  const openPrecaturStageMoveModalOnError = useCallback(
    async ({
      error,
      objectNameSingular,
      recordId,
      stageFieldName,
      stageValue,
      extraInput,
    }: {
      error: unknown;
      objectNameSingular: string;
      recordId: string;
      stageFieldName: string;
      stageValue: unknown;
      extraInput?: Record<string, unknown>;
    }): Promise<boolean> => {
      if (
        typeof stageValue !== 'string' ||
        !isPrecaturStageRuleMissingFieldsError(error) ||
        isDefined(store.get(precaturStageMoveRequestState.atom))
      ) {
        return false;
      }

      try {
        const check = await fetchPrecaturStageMoveCheck({
          objectNameSingular,
          recordId,
          stageFieldName,
          stageValue,
        });

        if (
          !isDefined(check) ||
          check.missingItems.length === 0 ||
          isDefined(store.get(precaturStageMoveRequestState.atom))
        ) {
          return false;
        }

        store.set(precaturStageMoveRequestState.atom, {
          objectNameSingular,
          recordId,
          check,
          extraInput,
        });
        openModal(PRECATUR_STAGE_MOVE_MODAL_ID);

        return true;
      } catch {
        return false;
      }
    },
    [fetchPrecaturStageMoveCheck, openModal, store],
  );

  return { openPrecaturStageMoveModalOnError };
};
