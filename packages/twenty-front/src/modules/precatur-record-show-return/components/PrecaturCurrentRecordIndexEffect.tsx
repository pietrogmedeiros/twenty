import { contextStoreCurrentViewIdComponentState } from '@/context-store/states/contextStoreCurrentViewIdComponentState';
import { precaturCurrentRecordIndexState } from '@/precatur-record-show-return/states/precaturCurrentRecordIndexState';
import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';
import { useSetAtomState } from '@/ui/utilities/state/jotai/hooks/useSetAtomState';
import { useEffect } from 'react';
import { isNonEmptyString } from '@sniptt/guards';

// Marca qual lista (visão) está na tela, para o retorno do card saber de onde
// ler o filtro e a classificação em uso.
export const PrecaturCurrentRecordIndexEffect = ({
  recordIndexId,
}: {
  recordIndexId: string;
}) => {
  const contextStoreCurrentViewId = useAtomComponentStateValue(
    contextStoreCurrentViewIdComponentState,
  );
  const setPrecaturCurrentRecordIndex = useSetAtomState(
    precaturCurrentRecordIndexState,
  );

  useEffect(() => {
    setPrecaturCurrentRecordIndex(
      isNonEmptyString(contextStoreCurrentViewId)
        ? { recordIndexId, viewId: contextStoreCurrentViewId }
        : null,
    );
  }, [contextStoreCurrentViewId, recordIndexId, setPrecaturCurrentRecordIndex]);

  return null;
};
