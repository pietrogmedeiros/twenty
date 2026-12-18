import { precaturCurrentPageScrollPositionsState } from '@/precatur-record-show-return/states/precaturCurrentPageScrollPositionsState';
import { precaturPendingReturnLocationState } from '@/precatur-record-show-return/states/precaturPendingReturnLocationState';
import { precaturPreviousLocationState } from '@/precatur-record-show-return/states/precaturPreviousLocationState';
import { precaturRecordShowReturnLocationState } from '@/precatur-record-show-return/states/precaturRecordShowReturnLocationState';
import { getPrecaturReturnViewStateSnapshot } from '@/precatur-record-show-return/utils/getPrecaturReturnViewStateSnapshot';
import { isPrecaturRestorableScrollWrapperId } from '@/precatur-record-show-return/utils/isPrecaturRestorableScrollWrapperId';
import { restorePrecaturScrollPositions } from '@/precatur-record-show-return/utils/restorePrecaturScrollPositions';
import { useStore } from 'jotai';
import { useEffect } from 'react';
import { matchPath, useLocation } from 'react-router-dom';
import { AppPath } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

// Lembra de onde o usuário veio ao abrir um card em tela cheia (Ctrl+Enter no
// painel lateral, link, abrir em página) e devolve a rolagem da lista ao voltar,
// pelo botão Fechar do card ou pelo Voltar do navegador.
export const PrecaturRecordShowReturnEffect = () => {
  const location = useLocation();
  const store = useStore();

  const currentPath = `${location.pathname}${location.search}`;
  const isRecordShowPage = isDefined(
    matchPath(AppPath.RecordShowPage, location.pathname),
  );

  useEffect(() => {
    if (isRecordShowPage) {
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
  }, [currentPath, isRecordShowPage, store]);

  useEffect(() => {
    const previousLocation = store.get(precaturPreviousLocationState.atom);

    store.set(precaturPreviousLocationState.atom, {
      path: currentPath,
      isRecordShowPage,
    });

    if (isRecordShowPage) {
      store.set(precaturPendingReturnLocationState.atom, null);

      // Só a entrada vinda de uma lista define a volta. Andar entre cards
      // (setas, registros ligados) ou um F5 no card mantém a volta original.
      if (isDefined(previousLocation) && !previousLocation.isRecordShowPage) {
        const isComingFromRecordIndexPage = isDefined(
          matchPath(
            AppPath.RecordIndexPage,
            previousLocation.path.split('?')[0],
          ),
        );

        store.set(precaturRecordShowReturnLocationState.atom, {
          path: previousLocation.path,
          scrollPositions: store.get(
            precaturCurrentPageScrollPositionsState.atom,
          ),
          viewState: isComingFromRecordIndexPage
            ? getPrecaturReturnViewStateSnapshot(store)
            : null,
        });
      }

      return;
    }

    const returnLocation = store.get(
      precaturRecordShowReturnLocationState.atom,
    );

    if (!isDefined(returnLocation)) {
      store.set(precaturPendingReturnLocationState.atom, null);
      return;
    }

    store.set(precaturRecordShowReturnLocationState.atom, null);

    if (returnLocation.path !== currentPath) {
      store.set(precaturPendingReturnLocationState.atom, null);
      return;
    }

    // A lista consome a volta a cada vez que recarrega a visão (pode ter sido
    // antes deste efeito, no mesmo ciclo, ou depois). Vale até a próxima troca de página.
    store.set(precaturPendingReturnLocationState.atom, returnLocation);

    return restorePrecaturScrollPositions(returnLocation.scrollPositions);
  }, [currentPath, isRecordShowPage, store]);

  return null;
};
