import { type PrecaturVisitedLocation } from '@/precatur-record-show-return/types/PrecaturVisitedLocation';
import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

export const precaturPreviousLocationState =
  createAtomState<PrecaturVisitedLocation | null>({
    key: 'precaturPreviousLocationState',
    defaultValue: null,
  });
