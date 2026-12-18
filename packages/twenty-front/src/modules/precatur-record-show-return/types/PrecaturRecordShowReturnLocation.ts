import { type PrecaturReturnViewState } from '@/precatur-record-show-return/types/PrecaturReturnViewState';
import { type PrecaturScrollPositions } from '@/precatur-record-show-return/types/PrecaturScrollPositions';

// Lista de onde o usuário abriu um card em tela cheia.
export type PrecaturRecordShowReturnLocation = {
  version: 2;
  // URL da lista (pathname + search)
  path: string;
  // posição da lista no histórico do navegador (history.state.idx do react-router)
  historyIndex: number | null;
  // último card visitado desde a saída da lista: um desvio (Proposta,
  // Configurações) que volta para este card mantém a volta
  lastRecordShowPath: string;
  scrollPositions: PrecaturScrollPositions;
  viewState: PrecaturReturnViewState | null;
};
