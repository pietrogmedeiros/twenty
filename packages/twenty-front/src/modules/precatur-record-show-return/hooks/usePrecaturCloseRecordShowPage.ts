import { precaturRecordShowReturnLocationState } from '@/precatur-record-show-return/states/precaturRecordShowReturnLocationState';
import { getPrecaturHistoryIndex } from '@/precatur-record-show-return/utils/getPrecaturHistoryIndex';
import { getPrecaturReturnNavigationPath } from '@/precatur-record-show-return/utils/getPrecaturReturnNavigationPath';
import { isPrecaturRecordShowReturnLocation } from '@/precatur-record-show-return/utils/isPrecaturRecordShowReturnLocation';
import { useSidePanelMenu } from '@/side-panel/hooks/useSidePanelMenu';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { isDefined } from 'twenty-shared/utils';

export const usePrecaturCloseRecordShowPage = () => {
  const precaturRecordShowReturnLocation = useAtomStateValue(
    precaturRecordShowReturnLocationState,
  );
  const navigate = useNavigate();
  const { closeSidePanelMenu } = useSidePanelMenu();

  const returnLocation = isPrecaturRecordShowReturnLocation(
    precaturRecordShowReturnLocation,
  )
    ? precaturRecordShowReturnLocation
    : null;

  const closeRecordShowPage = useCallback(() => {
    if (!isDefined(returnLocation)) {
      return;
    }

    closeSidePanelMenu();

    // Volta no histórico até a lista, como o Voltar do navegador: fechar não
    // empilha uma entrada nova, e o Avançar ainda reabre o card.
    const currentHistoryIndex = getPrecaturHistoryIndex();

    if (
      isDefined(returnLocation.historyIndex) &&
      isDefined(currentHistoryIndex) &&
      currentHistoryIndex > returnLocation.historyIndex
    ) {
      // oxlint-disable-next-line twenty/no-navigate-prefer-link
      navigate(returnLocation.historyIndex - currentHistoryIndex);
      return;
    }

    // oxlint-disable-next-line twenty/no-navigate-prefer-link
    navigate(getPrecaturReturnNavigationPath(returnLocation), {
      replace: true,
    });
  }, [closeSidePanelMenu, navigate, returnLocation]);

  return {
    canCloseRecordShowPage: isDefined(returnLocation),
    closeRecordShowPage,
  };
};
