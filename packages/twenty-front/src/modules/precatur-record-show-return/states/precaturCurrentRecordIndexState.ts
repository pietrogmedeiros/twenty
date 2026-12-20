import { type PrecaturCurrentRecordIndex } from '@/precatur-record-show-return/types/PrecaturCurrentRecordIndex';
import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

export const precaturCurrentRecordIndexState =
  createAtomState<PrecaturCurrentRecordIndex | null>({
    key: 'precaturCurrentRecordIndexState',
    defaultValue: null,
  });
