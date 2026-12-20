// Precatur: each column scrolls on its own. The id is stable per board and
// record group, and starts with "scroll-wrapper-" and contains "record-board"
// so the return to the list after closing a card (precatur-record-show-return)
// saves and restores the scroll of each column, like the board's own scroll.
export const getRecordBoardColumnScrollHtmlId = ({
  recordBoardId,
  recordGroupId,
}: {
  recordBoardId: string;
  recordGroupId: string;
}): string =>
  `scroll-wrapper-record-board-column-${recordBoardId}-${recordGroupId}`;
