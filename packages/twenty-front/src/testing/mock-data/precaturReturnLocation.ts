import { type RecordFilter } from '@/object-record/record-filter/types/RecordFilter';
import { type PrecaturRecordShowReturnLocation } from '@/precatur-record-show-return/types/PrecaturRecordShowReturnLocation';
import { ViewSortDirection } from '~/generated-metadata/graphql';

export const PRECATUR_TEST_VIEW_ID = 'view-1';
export const PRECATUR_TEST_RECORD_INDEX_ID = `negociacoes-${PRECATUR_TEST_VIEW_ID}`;

export const PRECATUR_TEST_ESFERA_FILTER = {
  id: 'filter-1',
  fieldMetadataId: 'field-esfera',
  operand: 'CONTAINS',
  displayValue: 'Estadual',
  label: 'Esfera',
  type: 'MULTI_SELECT',
  value: '["ESTADUAL"]',
} as unknown as RecordFilter;

export const buildPrecaturTestReturnLocation = (
  path: string,
): PrecaturRecordShowReturnLocation => ({
  version: 2,
  path,
  historyIndex: null,
  lastRecordShowPath: '/object/negociacao/abc',
  scrollPositions: {},
  viewState: {
    recordIndexId: PRECATUR_TEST_RECORD_INDEX_ID,
    viewId: PRECATUR_TEST_VIEW_ID,
    recordFilters: [PRECATUR_TEST_ESFERA_FILTER],
    recordFilterGroups: [],
    recordSorts: [
      {
        id: 'sort-1',
        fieldMetadataId: 'field-name',
        direction: ViewSortDirection.ASC,
      },
    ],
    anyFieldFilterValue: 'joao',
  },
});
