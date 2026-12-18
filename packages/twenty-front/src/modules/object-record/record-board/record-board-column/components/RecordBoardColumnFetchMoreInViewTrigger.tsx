import { useEffect } from 'react';
import { useInView } from 'react-intersection-observer';
import { isDefined } from 'twenty-shared/utils';

import { recordBoardColumnFetchMoreTriggerInViewComponentFamilyState } from '@/object-record/record-board/states/recordBoardColumnFetchMoreTriggerInViewComponentFamilyState';
import { useSetAtomComponentFamilyState } from '@/ui/utilities/state/jotai/hooks/useSetAtomComponentFamilyState';

type RecordBoardColumnFetchMoreInViewTriggerProps = {
  recordBoardColumnId: string;
  columnScrollElement: HTMLDivElement | null;
};

// Precatur: one trigger per column, right after its last loaded card and
// observed inside the column's own scroll, replaces the single trigger at the
// bottom of the whole board. Half a column height ahead is enough to load
// before the end shows up, without prefetching every column on open.
// A trigger above the visible area also counts: a jump past it (dragging the
// scrollbar, or the scroll restored on the way back from a card) lands on the
// loading skeletons, and must keep loading until the trigger is below again.
const FETCH_MORE_TRIGGER_ROOT_MARGIN = '1000000px 0px 50% 0px';

export const RecordBoardColumnFetchMoreInViewTrigger = ({
  recordBoardColumnId,
  columnScrollElement,
}: RecordBoardColumnFetchMoreInViewTriggerProps) => {
  const setRecordBoardColumnFetchMoreTriggerInView =
    useSetAtomComponentFamilyState(
      recordBoardColumnFetchMoreTriggerInViewComponentFamilyState,
      recordBoardColumnId,
    );

  const { ref, inView } = useInView({
    root: columnScrollElement,
    rootMargin: FETCH_MORE_TRIGGER_ROOT_MARGIN,
    skip: !isDefined(columnScrollElement),
  });

  useEffect(() => {
    setRecordBoardColumnFetchMoreTriggerInView(inView);
  }, [inView, setRecordBoardColumnFetchMoreTriggerInView]);

  useEffect(
    () => () => setRecordBoardColumnFetchMoreTriggerInView(false),
    [setRecordBoardColumnFetchMoreTriggerInView],
  );

  return <div ref={ref} />;
};
