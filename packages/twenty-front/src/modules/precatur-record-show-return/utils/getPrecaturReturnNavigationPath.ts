import { type PrecaturRecordShowReturnLocation } from '@/precatur-record-show-return/types/PrecaturRecordShowReturnLocation';
import { isDefined } from 'twenty-shared/utils';

// URL para reabrir a lista de origem fixando a visão: sem ?viewId o Twenty abre
// a última visão visitada, que pode ter mudado em outra aba.
export const getPrecaturReturnNavigationPath = (
  returnLocation: PrecaturRecordShowReturnLocation,
) => {
  const returnUrl = new URL(returnLocation.path, window.location.origin);

  if (
    isDefined(returnLocation.viewState) &&
    !returnUrl.searchParams.has('viewId')
  ) {
    returnUrl.searchParams.set('viewId', returnLocation.viewState.viewId);
  }

  return `${returnUrl.pathname}${returnUrl.search}`;
};
