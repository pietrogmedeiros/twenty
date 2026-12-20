import { precaturRecordShowReturnLocationState } from '@/precatur-record-show-return/states/precaturRecordShowReturnLocationState';
import { type PrecaturRecordShowReturnLocation } from '@/precatur-record-show-return/types/PrecaturRecordShowReturnLocation';
import { isPrecaturRecordShowReturnLocation } from '@/precatur-record-show-return/utils/isPrecaturRecordShowReturnLocation';
import { type useStore } from 'jotai';

export const getPrecaturValidReturnLocation = (
  store: ReturnType<typeof useStore>,
): PrecaturRecordShowReturnLocation | null => {
  const returnLocation: unknown = store.get(
    precaturRecordShowReturnLocationState.atom,
  );

  return isPrecaturRecordShowReturnLocation(returnLocation)
    ? returnLocation
    : null;
};
