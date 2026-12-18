import { RecordBoardComponentInstanceContext } from '@/object-record/record-board/states/contexts/RecordBoardComponentInstanceContext';
import { recordBoardColumnFetchMoreTriggerInViewComponentFamilyState } from '@/object-record/record-board/states/recordBoardColumnFetchMoreTriggerInViewComponentFamilyState';
import { recordBoardShouldFetchMoreInColumnComponentFamilyState } from '@/object-record/record-board/states/recordBoardShouldFetchMoreInColumnComponentFamilyState';
import { recordGroupDefinitionsComponentSelector } from '@/object-record/record-group/states/selectors/recordGroupDefinitionsComponentSelector';
import { createAtomComponentSelector } from '@/ui/utilities/state/jotai/utils/createAtomComponentSelector';

export const recordBoardHasColumnsToFetchMoreComponentSelector =
  createAtomComponentSelector<boolean>({
    key: 'recordBoardHasColumnsToFetchMoreComponentSelector',
    componentInstanceContext: RecordBoardComponentInstanceContext,
    get:
      ({ instanceId }) =>
      ({ get }) => {
        const recordGroupDefinitions = get(
          recordGroupDefinitionsComponentSelector,
          { instanceId },
        );

        // Precatur: only columns whose own scroll reached the bottom ask for
        // their next page.
        return recordGroupDefinitions.some(
          (recordGroupDefinition) =>
            get(recordBoardShouldFetchMoreInColumnComponentFamilyState, {
              instanceId,
              familyKey: recordGroupDefinition.id,
            }) &&
            get(recordBoardColumnFetchMoreTriggerInViewComponentFamilyState, {
              instanceId,
              familyKey: recordGroupDefinition.id,
            }),
        );
      },
  });
