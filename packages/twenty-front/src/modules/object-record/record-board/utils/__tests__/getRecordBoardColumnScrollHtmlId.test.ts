import { getRecordBoardColumnScrollHtmlId } from '@/object-record/record-board/utils/getRecordBoardColumnScrollHtmlId';
import { isPrecaturRestorableScrollWrapperId } from '@/precatur-record-show-return/utils/isPrecaturRestorableScrollWrapperId';

describe('getRecordBoardColumnScrollHtmlId', () => {
  it('should be unique per board and record group', () => {
    const first = getRecordBoardColumnScrollHtmlId({
      recordBoardId: 'board-a',
      recordGroupId: 'group-1',
    });

    expect(first).not.toBe(
      getRecordBoardColumnScrollHtmlId({
        recordBoardId: 'board-a',
        recordGroupId: 'group-2',
      }),
    );
    expect(first).not.toBe(
      getRecordBoardColumnScrollHtmlId({
        recordBoardId: 'board-b',
        recordGroupId: 'group-1',
      }),
    );
  });

  it('should be restored by the return to the list after closing a card', () => {
    expect(
      isPrecaturRestorableScrollWrapperId(
        getRecordBoardColumnScrollHtmlId({
          recordBoardId: 'board-a',
          recordGroupId: 'group-1',
        }),
      ),
    ).toBe(true);
  });
});
