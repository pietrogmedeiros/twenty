import { type PrecaturRecordShowReturnLocation } from '@/precatur-record-show-return/types/PrecaturRecordShowReturnLocation';
import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

// Volta já feita cuja visão ainda não foi recarregada pela lista
// (quando a lista termina de montar depois do efeito de volta).
export const precaturPendingReturnLocationState =
  createAtomState<PrecaturRecordShowReturnLocation | null>({
    key: 'precaturPendingReturnLocationState',
    defaultValue: null,
  });
