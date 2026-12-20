import { isPrecaturRecordShowReturnLocation } from '@/precatur-record-show-return/utils/isPrecaturRecordShowReturnLocation';
import { buildPrecaturTestReturnLocation } from '~/testing/mock-data/precaturReturnLocation';

describe('isPrecaturRecordShowReturnLocation', () => {
  it('aceita o formato atual, com e sem viewState', () => {
    const returnLocation = buildPrecaturTestReturnLocation('/objects/x');

    expect(isPrecaturRecordShowReturnLocation(returnLocation)).toBe(true);
    expect(
      isPrecaturRecordShowReturnLocation({
        ...returnLocation,
        viewState: null,
      }),
    ).toBe(true);
  });

  it('recusa formatos antigos ou quebrados', () => {
    const returnLocation = buildPrecaturTestReturnLocation('/objects/x');

    expect(isPrecaturRecordShowReturnLocation(null)).toBe(false);
    expect(
      isPrecaturRecordShowReturnLocation({
        path: '/objects/x',
        scrollPositions: {},
      }),
    ).toBe(false);
    expect(
      isPrecaturRecordShowReturnLocation({
        ...returnLocation,
        scrollPositions: { a: { top: '1', left: 0 } },
      }),
    ).toBe(false);
    expect(
      isPrecaturRecordShowReturnLocation({
        ...returnLocation,
        viewState: { ...returnLocation.viewState, recordFilterGroups: null },
      }),
    ).toBe(false);
  });
});
