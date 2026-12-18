import { currentRecordFilterGroupsComponentState } from '@/object-record/record-filter-group/states/currentRecordFilterGroupsComponentState';
import { anyFieldFilterValueComponentState } from '@/object-record/record-filter/states/anyFieldFilterValueComponentState';
import { currentRecordFiltersComponentState } from '@/object-record/record-filter/states/currentRecordFiltersComponentState';
import { currentRecordSortsComponentState } from '@/object-record/record-sort/states/currentRecordSortsComponentState';
import { getRecordIndexIdFromObjectNamePluralAndViewId } from '@/object-record/utils/getRecordIndexIdFromObjectNamePluralAndViewId';
import { precaturPendingReturnLocationState } from '@/precatur-record-show-return/states/precaturPendingReturnLocationState';
import { getPrecaturValidReturnLocation } from '@/precatur-record-show-return/utils/getPrecaturValidReturnLocation';
import { isPrecaturReturnPathMatch } from '@/precatur-record-show-return/utils/isPrecaturReturnPathMatch';
import { type useStore } from 'jotai';
import { isDefined } from 'twenty-shared/utils';

// Chamado logo depois de o Twenty recarregar a visão salva na lista: se for a
// volta de um card aberto a partir desta mesma lista e visão, devolve o filtro,
// os grupos de filtro, a classificação e a busca em uso (inclusive os não
// salvos). Assim a lista não refaz a busca e a rolagem continua valendo.
// A lista recarrega a visão mais de uma vez ao montar; isto vale para todas as
// recargas durante a janela da volta (curta, termina quando o usuário mexe).
export const applyPrecaturReturnViewState = ({
  store,
  viewId,
  objectNamePlural,
}: {
  store: ReturnType<typeof useStore>;
  viewId: string;
  objectNamePlural: string;
}) => {
  // A volta ainda não processada pelo efeito de volta (a lista carregou antes
  // dele, no mesmo ciclo) tem prioridade sobre a pendente.
  const returnLocation = getPrecaturValidReturnLocation(store);
  const candidate =
    isDefined(returnLocation) &&
    isPrecaturReturnPathMatch({
      returnLocation,
      pathname: window.location.pathname,
      search: window.location.search,
    })
      ? returnLocation
      : store.get(precaturPendingReturnLocationState.atom);

  if (!isDefined(candidate) || !isDefined(candidate.viewState)) {
    return;
  }

  const { viewState } = candidate;
  const recordIndexId = getRecordIndexIdFromObjectNamePluralAndViewId(
    objectNamePlural,
    viewId,
  );

  // Outra visão (ou o primeiro desenho com a visão anterior): não mexe.
  if (
    viewState.viewId !== viewId ||
    viewState.recordIndexId !== recordIndexId
  ) {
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
  store.set(
    anyFieldFilterValueComponentState.atomFamily(instanceKey),
    viewState.anyFieldFilterValue,
  );
};
