import { currentRecordFilterGroupsComponentState } from '@/object-record/record-filter-group/states/currentRecordFilterGroupsComponentState';
import { anyFieldFilterValueComponentState } from '@/object-record/record-filter/states/anyFieldFilterValueComponentState';
import { currentRecordFiltersComponentState } from '@/object-record/record-filter/states/currentRecordFiltersComponentState';
import { currentRecordSortsComponentState } from '@/object-record/record-sort/states/currentRecordSortsComponentState';
import { precaturCurrentRecordIndexState } from '@/precatur-record-show-return/states/precaturCurrentRecordIndexState';
import { type PrecaturReturnViewState } from '@/precatur-record-show-return/types/PrecaturReturnViewState';
import { type useStore } from 'jotai';
import { isDefined } from 'twenty-shared/utils';

// Lê o filtro/classificação/busca em uso na lista que acabou de ser deixada.
export const getPrecaturReturnViewStateSnapshot = (
  store: ReturnType<typeof useStore>,
): PrecaturReturnViewState | null => {
  const currentRecordIndex = store.get(precaturCurrentRecordIndexState.atom);

  if (!isDefined(currentRecordIndex)) {
    return null;
  }

  const instanceKey = { instanceId: currentRecordIndex.recordIndexId };

  return {
    ...currentRecordIndex,
    recordFilters: store.get(
      currentRecordFiltersComponentState.atomFamily(instanceKey),
    ),
    recordFilterGroups: store.get(
      currentRecordFilterGroupsComponentState.atomFamily(instanceKey),
    ),
    recordSorts: store.get(
      currentRecordSortsComponentState.atomFamily(instanceKey),
    ),
    anyFieldFilterValue: store.get(
      anyFieldFilterValueComponentState.atomFamily(instanceKey),
    ),
  };
};
