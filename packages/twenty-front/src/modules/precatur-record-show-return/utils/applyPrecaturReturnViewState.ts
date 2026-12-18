import { currentRecordFilterGroupsComponentState } from '@/object-record/record-filter-group/states/currentRecordFilterGroupsComponentState';
import { currentRecordFiltersComponentState } from '@/object-record/record-filter/states/currentRecordFiltersComponentState';
import { currentRecordSortsComponentState } from '@/object-record/record-sort/states/currentRecordSortsComponentState';
import { getRecordIndexIdFromObjectNamePluralAndViewId } from '@/object-record/utils/getRecordIndexIdFromObjectNamePluralAndViewId';
import { precaturPendingReturnLocationState } from '@/precatur-record-show-return/states/precaturPendingReturnLocationState';
import { precaturRecordShowReturnLocationState } from '@/precatur-record-show-return/states/precaturRecordShowReturnLocationState';
import { type useStore } from 'jotai';
import { isDefined } from 'twenty-shared/utils';

// Chamado logo depois de o Twenty recarregar a visão salva na lista: se for a
// volta de um card aberto a partir desta mesma lista, devolve o filtro, os grupos
// de filtro e a classificação que estavam em uso (inclusive os não salvos).
// Assim a lista não refaz a busca e a rolagem continua valendo.
// A lista recarrega a visão mais de uma vez ao montar, então isto vale para
// todas as recargas dessa visão até o usuário sair da página.
export const applyPrecaturReturnViewState = ({
  store,
  viewId,
  objectNamePlural,
}: {
  store: ReturnType<typeof useStore>;
  viewId: string;
  objectNamePlural: string;
}) => {
  const currentPath = `${window.location.pathname}${window.location.search}`;
  const pendingReturnLocation = store.get(
    precaturPendingReturnLocationState.atom,
  );
  const returnLocation = store.get(precaturRecordShowReturnLocationState.atom);

  const candidate =
    isDefined(returnLocation) && returnLocation.path === currentPath
      ? returnLocation
      : pendingReturnLocation;

  if (!isDefined(candidate) || !isDefined(candidate.viewState)) {
    return;
  }

  const { viewState } = candidate;
  const recordIndexId = getRecordIndexIdFromObjectNamePluralAndViewId(
    objectNamePlural,
    viewId,
  );

  // Outra visão foi aberta: a volta não vale mais.
  if (
    viewState.viewId !== viewId ||
    viewState.recordIndexId !== recordIndexId
  ) {
    store.set(precaturPendingReturnLocationState.atom, null);
    return;
  }

  const instanceKey = { instanceId: recordIndexId };

  store.set(
    currentRecordFiltersComponentState.atomFamily(instanceKey),
    viewState.recordFilters,
  );
  store.set(
    currentRecordFilterGroupsComponentState.atomFamily(instanceKey),
    viewState.recordFilterGroups,
  );
  store.set(
    currentRecordSortsComponentState.atomFamily(instanceKey),
    viewState.recordSorts,
  );
};
