import { currentRecordFiltersComponentState } from '@/object-record/record-filter/states/currentRecordFiltersComponentState';
import { currentRecordSortsComponentState } from '@/object-record/record-sort/states/currentRecordSortsComponentState';
import { type RecordFilter } from '@/object-record/record-filter/types/RecordFilter';
import { precaturPendingReturnLocationState } from '@/precatur-record-show-return/states/precaturPendingReturnLocationState';
import { precaturRecordShowReturnLocationState } from '@/precatur-record-show-return/states/precaturRecordShowReturnLocationState';
import { type PrecaturRecordShowReturnLocation } from '@/precatur-record-show-return/types/PrecaturRecordShowReturnLocation';
import { applyPrecaturReturnViewState } from '@/precatur-record-show-return/utils/applyPrecaturReturnViewState';
import { createStore } from 'jotai';
import { ViewSortDirection } from '~/generated-metadata/graphql';

const VIEW_ID = 'view-1';
const RECORD_INDEX_ID = `negociacoes-${VIEW_ID}`;

const ESFERA_FILTER = {
  id: 'filter-1',
  fieldMetadataId: 'field-esfera',
  operand: 'CONTAINS',
  displayValue: 'Estadual',
  label: 'Esfera',
  type: 'MULTI_SELECT',
  value: '["ESTADUAL"]',
} as unknown as RecordFilter;

const buildReturnLocation = (
  path: string,
): PrecaturRecordShowReturnLocation => ({
  path,
  scrollPositions: {},
  viewState: {
    recordIndexId: RECORD_INDEX_ID,
    viewId: VIEW_ID,
    recordFilters: [ESFERA_FILTER],
    recordFilterGroups: [],
    recordSorts: [
      {
        id: 'sort-1',
        fieldMetadataId: 'field-name',
        direction: ViewSortDirection.ASC,
      },
    ],
  },
});

const filtersAtom = currentRecordFiltersComponentState.atomFamily({
  instanceId: RECORD_INDEX_ID,
});
const sortsAtom = currentRecordSortsComponentState.atomFamily({
  instanceId: RECORD_INDEX_ID,
});

describe('applyPrecaturReturnViewState', () => {
  beforeEach(() => {
    window.history.pushState({}, '', '/objects/negociacoes');
  });

  it('devolve o filtro e a classificação não salvos na volta para a mesma lista', () => {
    const store = createStore();
    store.set(
      precaturPendingReturnLocationState.atom,
      buildReturnLocation('/objects/negociacoes'),
    );
    store.set(filtersAtom, []);

    applyPrecaturReturnViewState({
      store,
      viewId: VIEW_ID,
      objectNamePlural: 'negociacoes',
    });

    expect(store.get(filtersAtom)).toEqual([ESFERA_FILTER]);
    expect(store.get(sortsAtom)).toHaveLength(1);
  });

  it('reaplica a cada recarga da visão enquanto a volta vale', () => {
    const store = createStore();
    store.set(
      precaturPendingReturnLocationState.atom,
      buildReturnLocation('/objects/negociacoes'),
    );

    applyPrecaturReturnViewState({
      store,
      viewId: VIEW_ID,
      objectNamePlural: 'negociacoes',
    });
    store.set(filtersAtom, []);
    applyPrecaturReturnViewState({
      store,
      viewId: VIEW_ID,
      objectNamePlural: 'negociacoes',
    });

    expect(store.get(filtersAtom)).toEqual([ESFERA_FILTER]);
  });

  it('usa a volta ainda não processada quando a lista carrega antes do efeito de volta', () => {
    const store = createStore();
    store.set(
      precaturRecordShowReturnLocationState.atom,
      buildReturnLocation('/objects/negociacoes'),
    );

    applyPrecaturReturnViewState({
      store,
      viewId: VIEW_ID,
      objectNamePlural: 'negociacoes',
    });

    expect(store.get(filtersAtom)).toEqual([ESFERA_FILTER]);
  });

  it('não mexe em outra visão e descarta a volta', () => {
    const store = createStore();
    store.set(
      precaturPendingReturnLocationState.atom,
      buildReturnLocation('/objects/negociacoes'),
    );
    const otherFiltersAtom = currentRecordFiltersComponentState.atomFamily({
      instanceId: 'negociacoes-view-2',
    });

    applyPrecaturReturnViewState({
      store,
      viewId: 'view-2',
      objectNamePlural: 'negociacoes',
    });

    expect(store.get(otherFiltersAtom)).toEqual([]);
    expect(store.get(precaturPendingReturnLocationState.atom)).toBeNull();
  });

  it('não faz nada fora de uma volta', () => {
    const store = createStore();
    store.set(
      precaturRecordShowReturnLocationState.atom,
      buildReturnLocation('/objects/outra-lista'),
    );

    applyPrecaturReturnViewState({
      store,
      viewId: VIEW_ID,
      objectNamePlural: 'negociacoes',
    });

    expect(store.get(filtersAtom)).toEqual([]);
  });
});
