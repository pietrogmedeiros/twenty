import { precaturRecordShowReturnLocationState } from '@/precatur-record-show-return/states/precaturRecordShowReturnLocationState';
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

  const closeRecordShowPage = useCallback(() => {
    if (!isDefined(precaturRecordShowReturnLocation)) {
      return;
    }

    closeSidePanelMenu();
    // oxlint-disable-next-line twenty/no-navigate-prefer-link
    navigate(precaturRecordShowReturnLocation.path);
  }, [closeSidePanelMenu, navigate, precaturRecordShowReturnLocation]);

  return {
    canCloseRecordShowPage: isDefined(precaturRecordShowReturnLocation),
    closeRecordShowPage,
  };
};
