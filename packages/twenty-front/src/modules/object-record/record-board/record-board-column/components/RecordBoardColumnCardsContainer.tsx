import { styled } from '@linaria/react';
import { Fragment, useContext, useState } from 'react';
import { themeCssVariables } from 'twenty-ui/theme-constants';

import { RecordBoardContext } from '@/object-record/record-board/contexts/RecordBoardContext';
import { getRecordBoardColumnScrollHtmlId } from '@/object-record/record-board/utils/getRecordBoardColumnScrollHtmlId';
import { RecordBoardColumnFetchMoreInViewTrigger } from '@/object-record/record-board/record-board-column/components/RecordBoardColumnFetchMoreInViewTrigger';
import { RecordBoardColumnNewRecordButton } from '@/object-record/record-board/record-board-column/components/RecordBoardColumnNewRecordButton';
import { RecordBoardColumnLoadingSkeletonCards } from '@/object-record/record-board/record-board-column/components/RecordBoardColumnLoadingSkeletonCards';
import { recordBoardShouldFetchMoreInColumnComponentFamilyState } from '@/object-record/record-board/states/recordBoardShouldFetchMoreInColumnComponentFamilyState';
import { recordIndexRecordIdsByGroupComponentFamilyState } from '@/object-record/record-index/states/recordIndexRecordIdsByGroupComponentFamilyState';
import { useAtomComponentFamilyStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentFamilyStateValue';
import { DragDropItemDropTarget } from '@/ui/utilities/drag-and-drop/components/DragDropItemDropTarget';
import { RecordBoardCardContextProvider } from '@/object-record/record-board/record-board-card/components/RecordBoardCardContextProvider';

// Precatur: the cards scroll inside the column, so the mouse wheel only moves
// the column under the pointer. The scroll box is a plain block: as a flex
// container it would shrink the cards to fit instead of scrolling. The column
// has no right padding: the scrollbar gutter takes its place and is always
// reserved, so the cards keep the same width with or without a scrollbar.
// No scroll anchoring: after a jump onto the loading skeletons, the browser
// would keep them in view while each new page is inserted above them, and the
// column would load every remaining card instead of staying where it landed.
const StyledColumnScrollContainer = styled.div`
  flex: 1;
  min-height: 0;
  overflow-anchor: none;
  overflow-x: hidden;
  overflow-y: auto;
  overscroll-behavior-y: contain;
  scrollbar-gutter: stable;
  scrollbar-width: thin;
`;

const StyledColumnCardsContainer = styled.div`
  display: flex;
  flex-direction: column;
  min-height: 100%;
`;

const StyledNewButtonContainer = styled.div`
  padding-bottom: ${themeCssVariables.spacing[4]};
`;

type RecordBoardColumnCardsContainerProps = {
  recordBoardColumnId: string;
};

export const RecordBoardColumnCardsContainer = ({
  recordBoardColumnId,
}: RecordBoardColumnCardsContainerProps) => {
  const recordIndexRecordIdsByGroup = useAtomComponentFamilyStateValue(
    recordIndexRecordIdsByGroupComponentFamilyState,
    recordBoardColumnId,
  );

  const recordBoardShouldFetchMoreInColumn = useAtomComponentFamilyStateValue(
    recordBoardShouldFetchMoreInColumnComponentFamilyState,
    recordBoardColumnId,
  );

  const { recordBoardId } = useContext(RecordBoardContext);

  const [columnScrollElement, setColumnScrollElement] =
    useState<HTMLDivElement | null>(null);

  return (
    <StyledColumnScrollContainer
      id={getRecordBoardColumnScrollHtmlId({
        recordBoardId,
        recordGroupId: recordBoardColumnId,
      })}
      ref={setColumnScrollElement}
      data-record-board-column-scroll="true"
    >
      <StyledColumnCardsContainer data-replay-ignore-mutations="true">
        {recordIndexRecordIdsByGroup.map((recordId, index) => (
          <Fragment key={recordId}>
            <DragDropItemDropTarget
              index={index}
              droppableId={recordBoardColumnId}
              orientation="horizontal"
              compact
            />
            <RecordBoardCardContextProvider
              recordId={recordId}
              rowIndex={index}
              group={recordBoardColumnId}
            />
          </Fragment>
        ))}
        <RecordBoardColumnFetchMoreInViewTrigger
          recordBoardColumnId={recordBoardColumnId}
          columnScrollElement={columnScrollElement}
        />
        {recordBoardShouldFetchMoreInColumn ? (
          <RecordBoardColumnLoadingSkeletonCards />
        ) : null}
        <DragDropItemDropTarget
          index={recordIndexRecordIdsByGroup.length}
          droppableId={recordBoardColumnId}
          orientation="horizontal"
          compact
        />
        <StyledNewButtonContainer>
          <RecordBoardColumnNewRecordButton />
        </StyledNewButtonContainer>
      </StyledColumnCardsContainer>
    </StyledColumnScrollContainer>
  );
};
