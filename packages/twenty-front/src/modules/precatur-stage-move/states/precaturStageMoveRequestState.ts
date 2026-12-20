import { type PrecaturStageMoveRequest } from '@/precatur-stage-move/types/PrecaturStageMoveRequest';
import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

export const precaturStageMoveRequestState =
  createAtomState<PrecaturStageMoveRequest | null>({
    key: 'precaturStageMoveRequestState',
    defaultValue: null,
  });
