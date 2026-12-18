import { type RecordFilterGroup } from '@/object-record/record-filter-group/types/RecordFilterGroup';
import { type RecordFilter } from '@/object-record/record-filter/types/RecordFilter';
import { type RecordSort } from '@/object-record/record-sort/types/RecordSort';

// Filtro, grupos de filtro, classificação e busca da lista na hora em que o card
// foi aberto, inclusive os não salvos (o Twenty os apaga ao remontar a lista).
export type PrecaturReturnViewState = {
  recordIndexId: string;
  viewId: string;
  recordFilters: RecordFilter[];
  recordFilterGroups: RecordFilterGroup[];
  recordSorts: RecordSort[];
  anyFieldFilterValue: string;
};
