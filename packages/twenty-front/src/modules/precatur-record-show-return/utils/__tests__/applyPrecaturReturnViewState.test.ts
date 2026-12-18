import { anyFieldFilterValueComponentState } from '@/object-record/record-filter/states/anyFieldFilterValueComponentState';
import { currentRecordFiltersComponentState } from '@/object-record/record-filter/states/currentRecordFiltersComponentState';
import { currentRecordSortsComponentState } from '@/object-record/record-sort/states/currentRecordSortsComponentState';
import { precaturPendingReturnLocationState } from '@/precatur-record-show-return/states/precaturPendingReturnLocationState';
import { precaturRecordShowReturnLocationState } from '@/precatur-record-show-return/states/precaturRecordShowReturnLocationState';
import { applyPrecaturReturnViewState } from '@/precatur-record-show-return/utils/applyPrecaturReturnViewState';
import {
  buildPrecaturTestReturnLocation,
  PRECATUR_TEST_ESFERA_FILTER,
  PRECATUR_TEST_RECORD_INDEX_ID,
  PRECATUR_TEST_VIEW_ID,
} from '~/testing/mock-data/precaturReturnLocation';
import { createStore } from 'jotai';

const instanceKey = { instanceId: PRECATUR_TEST_RECORD_INDEX_ID };
const filtersAtom = currentRecordFiltersComponentState.atomFamily(instanceKey);
const sortsAtom = currentRecordSortsComponentState.atomFamily(instanceKey);
const anyFieldAtom = anyFieldFilterValueComponentState.atomFamily(instanceKey);

const apply = (store: ReturnType<typeof createStore>, viewId: string) =>
  applyPrecaturReturnViewState({
    store,
    viewId,
    objectNamePlural: 'negociacoes',
  });

describe('applyPrecaturReturnViewState', () => {
  const initialUrl = window.location.href;

  beforeEach(() => {
    window.history.replaceState({}, '', '/objects/negociacoes');
  });

  afterEach(() => {
    sessionStorage.clear();
    window.history.replaceState({}, '', initialUrl);
  });

  it('devolve filtro, classificação e busca não salvos na volta para a mesma lista', () => {
    const store = createStore();
    store.set(
      precaturPendingReturnLocationState.atom,
      buildPrecaturTestReturnLocation('/objects/negociacoes'),
    );

    apply(store, PRECATUR_TEST_VIEW_ID);

    expect(store.get(filtersAtom)).toEqual([PRECATUR_TEST_ESFERA_FILTER]);
    expect(store.get(sortsAtom)).toHaveLength(1);
    expect(store.get(anyFieldAtom)).toBe('joao');
  });

  it('reaplica a cada recarga da visão enquanto a volta está pendente', () => {
    const store = createStore();
    store.set(
      precaturPendingReturnLocationState.atom,
      buildPrecaturTestReturnLocation('/objects/negociacoes'),
    );

    apply(store, PRECATUR_TEST_VIEW_ID);
    store.set(filtersAtom, []);
    apply(store, PRECATUR_TEST_VIEW_ID);

    expect(store.get(filtersAtom)).toEqual([PRECATUR_TEST_ESFERA_FILTER]);
  });

  it('usa a volta ainda não processada quando a lista carrega antes do efeito de volta', () => {
    const store = createStore();
    window.history.replaceState(
      {},
      '',
      `/objects/negociacoes?viewId=${PRECATUR_TEST_VIEW_ID}`,
    );
    store.set(
      precaturRecordShowReturnLocationState.atom,
      buildPrecaturTestReturnLocation('/objects/negociacoes'),
    );

    apply(store, PRECATUR_TEST_VIEW_ID);

    expect(store.get(filtersAtom)).toEqual([PRECATUR_TEST_ESFERA_FILTER]);
  });

  it('não mexe em outra visão e mantém a volta pendente', () => {
    const store = createStore();
    const returnLocation = buildPrecaturTestReturnLocation(
      '/objects/negociacoes',
    );
    store.set(precaturPendingReturnLocationState.atom, returnLocation);
    const otherFiltersAtom = currentRecordFiltersComponentState.atomFamily({
      instanceId: 'negociacoes-view-2',
    });

    apply(store, 'view-2');

    expect(store.get(otherFiltersAtom)).toEqual([]);
    expect(store.get(precaturPendingReturnLocationState.atom)).toBe(
      returnLocation,
    );
  });

  it('não faz nada fora de uma volta', () => {
    const store = createStore();
    store.set(
      precaturRecordShowReturnLocationState.atom,
      buildPrecaturTestReturnLocation('/objects/outra-lista'),
    );

    apply(store, PRECATUR_TEST_VIEW_ID);

    expect(store.get(filtersAtom)).toEqual([]);
  });

  it('ignora uma volta guardada em formato antigo', () => {
    const store = createStore();
    store.set(precaturRecordShowReturnLocationState.atom, {
      path: '/objects/negociacoes',
      scrollPositions: {},
    } as never);

    expect(() => apply(store, PRECATUR_TEST_VIEW_ID)).not.toThrow();
    expect(store.get(filtersAtom)).toEqual([]);
  });
});
