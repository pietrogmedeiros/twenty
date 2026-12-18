import { type PrecaturScrollPositions } from '@/precatur-record-show-return/types/PrecaturScrollPositions';
import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

export const precaturCurrentPageScrollPositionsState =
  createAtomState<PrecaturScrollPositions>({
    key: 'precaturCurrentPageScrollPositionsState',
    defaultValue: {},
  });
