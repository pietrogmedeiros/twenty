import { precaturCurrentPageScrollPositionsState } from '@/precatur-record-show-return/states/precaturCurrentPageScrollPositionsState';
import { precaturPendingReturnLocationState } from '@/precatur-record-show-return/states/precaturPendingReturnLocationState';
import { precaturPreviousLocationState } from '@/precatur-record-show-return/states/precaturPreviousLocationState';
import { precaturRecordShowReturnLocationState } from '@/precatur-record-show-return/states/precaturRecordShowReturnLocationState';
import { getPrecaturHistoryIndex } from '@/precatur-record-show-return/utils/getPrecaturHistoryIndex';
import { getPrecaturLocationKind } from '@/precatur-record-show-return/utils/getPrecaturLocationKind';
import { getPrecaturReturnViewStateSnapshot } from '@/precatur-record-show-return/utils/getPrecaturReturnViewStateSnapshot';
import { getPrecaturValidReturnLocation } from '@/precatur-record-show-return/utils/getPrecaturValidReturnLocation';
import { isPrecaturObjectWithoutReturn } from '@/precatur-record-show-return/utils/isPrecaturObjectWithoutReturn';
import { isPrecaturRestorableScrollWrapperId } from '@/precatur-record-show-return/utils/isPrecaturRestorableScrollWrapperId';
import { isPrecaturReturnPathMatch } from '@/precatur-record-show-return/utils/isPrecaturReturnPathMatch';
import { startPrecaturReturnWindow } from '@/precatur-record-show-return/utils/startPrecaturReturnWindow';
import { useStore } from 'jotai';
import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { isDefined } from 'twenty-shared/utils';

// Lembra de qual lista o usuário abriu um card em tela cheia (Ctrl+Enter no
// painel lateral, link do card, abrir em página) e, na volta a essa lista (X,
// Esc, Voltar do navegador ou "Negociações /"), devolve filtro e rolagem.
//
// - a volta nasce só quando se entra num card vindo de uma lista;
// - andar entre cards (setas, registros ligados) e F5 no card a mantêm;
// - um desvio para outra página (Proposta, Configurações) que volta para o
//   mesmo card também a mantém; chegar a outro card por outro caminho a apaga;
// - chegar a qualquer lista consome a volta (devolve se for a de origem).
export const PrecaturRecordShowReturnEffect = () => {
  const { pathname, search } = useLocation();
  const store = useStore();

  const currentPath = `${pathname}${search}`;
  const locationKind = getPrecaturLocationKind(pathname);

  useEffect(() => {
    if (locationKind !== 'record-index') {
      return;
    }

    store.set(precaturCurrentPageScrollPositionsState.atom, {});

    const handleScroll = (event: Event) => {
      const target = event.target;

      if (
        !(target instanceof HTMLElement) ||
        !isPrecaturRestorableScrollWrapperId(target.id)
      ) {
        return;
      }

      store.set(precaturCurrentPageScrollPositionsState.atom, (previous) => ({
        ...previous,
        [target.id]: { top: target.scrollTop, left: target.scrollLeft },
      }));
    };

    document.addEventListener('scroll', handleScroll, {
      capture: true,
      passive: true,
    });

    return () => {
      document.removeEventListener('scroll', handleScroll, { capture: true });
    };
  }, [currentPath, locationKind, store]);

  useEffect(() => {
    const previousLocation = store.get(precaturPreviousLocationState.atom);
    const returnLocation = getPrecaturValidReturnLocation(store);

    store.set(precaturPreviousLocationState.atom, {
      path: currentPath,
      kind: locationKind,
      historyIndex: getPrecaturHistoryIndex(),
    });

    if (locationKind === 'other') {
      store.set(precaturPendingReturnLocationState.atom, null);
      return;
    }

    if (locationKind === 'record-show') {
      store.set(precaturPendingReturnLocationState.atom, null);

      if (isPrecaturObjectWithoutReturn(pathname)) {
        store.set(precaturRecordShowReturnLocationState.atom, null);
        return;
      }

      if (previousLocation?.kind === 'record-index') {
        store.set(precaturRecordShowReturnLocationState.atom, {
          version: 2,
          path: previousLocation.path,
          historyIndex: previousLocation.historyIndex,
          lastRecordShowPath: currentPath,
          scrollPositions: store.get(
            precaturCurrentPageScrollPositionsState.atom,
          ),
          viewState: getPrecaturReturnViewStateSnapshot(store),
        });
        return;
      }

      const shouldKeepReturnLocation =
        isDefined(returnLocation) &&
        (!isDefined(previousLocation) ||
          previousLocation.kind === 'record-show' ||
          returnLocation.lastRecordShowPath === currentPath);

      store.set(
        precaturRecordShowReturnLocationState.atom,
        shouldKeepReturnLocation
          ? { ...returnLocation, lastRecordShowPath: currentPath }
          : null,
      );
      return;
    }

    store.set(precaturRecordShowReturnLocationState.atom, null);

    if (
      !isDefined(returnLocation) ||
      !isPrecaturReturnPathMatch({ returnLocation, pathname, search })
    ) {
      store.set(precaturPendingReturnLocationState.atom, null);
      return;
    }

    store.set(precaturPendingReturnLocationState.atom, returnLocation);

    return startPrecaturReturnWindow({
      scrollPositions: returnLocation.scrollPositions,
      onEnd: () => store.set(precaturPendingReturnLocationState.atom, null),
    });
  }, [currentPath, locationKind, pathname, search, store]);

  return null;
};
