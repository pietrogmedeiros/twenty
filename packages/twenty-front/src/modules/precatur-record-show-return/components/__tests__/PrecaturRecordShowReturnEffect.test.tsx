import { act, render } from '@testing-library/react';
import { createStore, Provider } from 'jotai';
import {
  MemoryRouter,
  type NavigateFunction,
  useNavigate,
} from 'react-router-dom';

import { PrecaturRecordShowReturnEffect } from '@/precatur-record-show-return/components/PrecaturRecordShowReturnEffect';
import { precaturCurrentRecordIndexState } from '@/precatur-record-show-return/states/precaturCurrentRecordIndexState';
import { precaturPendingReturnLocationState } from '@/precatur-record-show-return/states/precaturPendingReturnLocationState';
import { precaturRecordShowReturnLocationState } from '@/precatur-record-show-return/states/precaturRecordShowReturnLocationState';

const LIST = '/objects/negociacoes';
const CARD_A = '/object/negociacao/a';
const CARD_B = '/object/negociacao/b';

let navigateTo: NavigateFunction | undefined;

const NavigateCaptureEffect = () => {
  navigateTo = useNavigate();
  return null;
};

const setup = (initialPath: string) => {
  const store = createStore();
  store.set(precaturCurrentRecordIndexState.atom, {
    recordIndexId: 'negociacoes-view-1',
    viewId: 'view-1',
  });

  render(
    <Provider store={store}>
      <MemoryRouter
        initialEntries={[initialPath]}
        future={{ v7_startTransition: true, v7_relativeSplatPath: true }}
      >
        <PrecaturRecordShowReturnEffect />
        <NavigateCaptureEffect />
      </MemoryRouter>
    </Provider>,
  );

  const go = (path: string) => {
    act(() => {
      navigateTo?.(path);
    });
  };

  const returnLocation = () =>
    store.get(precaturRecordShowReturnLocationState.atom);

  return { store, go, returnLocation };
};

describe('PrecaturRecordShowReturnEffect', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });

  afterEach(() => {
    jest.useRealTimers();
    sessionStorage.clear();
  });

  it('cria a volta ao entrar num card vindo da lista, com o filtro em uso', () => {
    const { go, returnLocation } = setup(LIST);

    go(CARD_A);

    expect(returnLocation()?.path).toBe(LIST);
    expect(returnLocation()?.viewState?.viewId).toBe('view-1');
  });

  it('mantém a volta ao andar entre cards', () => {
    const { go, returnLocation } = setup(LIST);

    go(CARD_A);
    go(CARD_B);

    expect(returnLocation()?.path).toBe(LIST);
    expect(returnLocation()?.lastRecordShowPath).toBe(CARD_B);
  });

  it('mantém a volta num desvio (Proposta) que retorna ao mesmo card', () => {
    const { go, returnLocation } = setup(LIST);

    go(CARD_A);
    go('/precatur/proposta');
    expect(returnLocation()?.path).toBe(LIST);
    go(CARD_A);

    expect(returnLocation()?.path).toBe(LIST);
  });

  it('apaga a volta ao chegar a outro card por outra página', () => {
    const { go, returnLocation } = setup(LIST);

    go(CARD_A);
    go('/settings/profile');
    go(CARD_B);

    expect(returnLocation()).toBeNull();
  });

  it('não cria volta para painel nem workflow', () => {
    const { go, returnLocation } = setup(LIST);

    go('/object/dashboard/d1');
    expect(returnLocation()).toBeNull();

    go(LIST);
    go('/object/workflow/w1');
    expect(returnLocation()).toBeNull();
  });

  it('consome a volta ao chegar à lista e encerra a pendência ao fim da janela', () => {
    const { store, go, returnLocation } = setup(LIST);

    go(CARD_A);
    go(LIST);

    expect(returnLocation()).toBeNull();
    expect(store.get(precaturPendingReturnLocationState.atom)?.path).toBe(LIST);

    act(() => {
      jest.advanceTimersByTime(1500);
    });

    expect(store.get(precaturPendingReturnLocationState.atom)).toBeNull();
  });

  it('descarta a volta ao chegar a outra lista', () => {
    const { store, go, returnLocation } = setup(LIST);

    go(CARD_A);
    go('/objects/pessoas');

    expect(returnLocation()).toBeNull();
    expect(store.get(precaturPendingReturnLocationState.atom)).toBeNull();
  });
});
