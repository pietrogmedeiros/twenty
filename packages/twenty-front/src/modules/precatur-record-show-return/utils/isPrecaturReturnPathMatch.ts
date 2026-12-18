import { type PrecaturRecordShowReturnLocation } from '@/precatur-record-show-return/types/PrecaturRecordShowReturnLocation';
import { isNonEmptyString } from '@sniptt/guards';

// A lista em que o usuário chegou é a de origem? Mesma página e, quando a URL
// diz a visão, a mesma visão. Cobre a lista aberta com e sem ?viewId
// (Ctrl+Enter, "Negociações /" do título e o menu lateral variam nisso).
export const isPrecaturReturnPathMatch = ({
  returnLocation,
  pathname,
  search,
}: {
  returnLocation: PrecaturRecordShowReturnLocation;
  pathname: string;
  search: string;
}) => {
  const returnUrl = new URL(returnLocation.path, window.location.origin);

  if (returnUrl.pathname !== pathname) {
    return false;
  }

  const currentViewId = new URLSearchParams(search).get('viewId');
  const returnViewId =
    returnLocation.viewState?.viewId ?? returnUrl.searchParams.get('viewId');

  return (
    !isNonEmptyString(currentViewId) ||
    !isNonEmptyString(returnViewId) ||
    currentViewId === returnViewId
  );
};
