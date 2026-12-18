import { RecordBoardComponentInstanceContext } from '@/object-record/record-board/states/contexts/RecordBoardComponentInstanceContext';
import { createAtomComponentFamilyState } from '@/ui/utilities/state/jotai/utils/createAtomComponentFamilyState';

// Precatur: true while the bottom of a column (inside its own scroll) is near
// the visible area, so only that column asks for its next page.
export const recordBoardColumnFetchMoreTriggerInViewComponentFamilyState =
  createAtomComponentFamilyState<boolean, string>({
    key: 'recordBoardColumnFetchMoreTriggerInViewComponentFamilyState',
    defaultValue: false,
    componentInstanceContext: RecordBoardComponentInstanceContext,
  });
