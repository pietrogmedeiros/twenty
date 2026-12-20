import { type PrecaturRecordShowReturnLocation } from '@/precatur-record-show-return/types/PrecaturRecordShowReturnLocation';
import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

// Guardado na sessão da aba: um F5 no card aberto continua sabendo para onde voltar.
export const precaturRecordShowReturnLocationState =
  createAtomState<PrecaturRecordShowReturnLocation | null>({
    key: 'precaturRecordShowReturnLocationState',
    defaultValue: null,
    useSessionStorage: true,
  });
