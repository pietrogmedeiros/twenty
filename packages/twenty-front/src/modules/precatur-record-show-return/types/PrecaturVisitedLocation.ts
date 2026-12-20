import { type PrecaturLocationKind } from '@/precatur-record-show-return/types/PrecaturLocationKind';

export type PrecaturVisitedLocation = {
  path: string;
  kind: PrecaturLocationKind;
  historyIndex: number | null;
};
