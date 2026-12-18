import { type PrecaturReturnViewState } from '@/precatur-record-show-return/types/PrecaturReturnViewState';
import { type PrecaturScrollPositions } from '@/precatur-record-show-return/types/PrecaturScrollPositions';

// Tela de onde o usuário veio antes de abrir um card em tela cheia
// (Ctrl+Enter no painel lateral, ou qualquer outro caminho até /object/...).
export type PrecaturRecordShowReturnLocation = {
  path: string;
  scrollPositions: PrecaturScrollPositions;
  viewState: PrecaturReturnViewState | null;
};
