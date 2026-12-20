import { type PrecaturRecordShowReturnLocation } from '@/precatur-record-show-return/types/PrecaturRecordShowReturnLocation';
import { isDefined } from 'twenty-shared/utils';

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);

// O valor vem da sessionStorage da aba: um formato antigo ou estranho é ignorado.
export const isPrecaturRecordShowReturnLocation = (
  value: unknown,
): value is PrecaturRecordShowReturnLocation => {
  if (
    !isObject(value) ||
    value.version !== 2 ||
    typeof value.path !== 'string' ||
    typeof value.lastRecordShowPath !== 'string' ||
    !(value.historyIndex === null || typeof value.historyIndex === 'number') ||
    !isObject(value.scrollPositions)
  ) {
    return false;
  }

  const areScrollPositionsValid = Object.values(value.scrollPositions).every(
    (position) =>
      isObject(position) &&
      typeof position.top === 'number' &&
      typeof position.left === 'number',
  );

  if (!areScrollPositionsValid) {
    return false;
  }

  const { viewState } = value;

  return (
    !isDefined(viewState) ||
    (isObject(viewState) &&
      typeof viewState.recordIndexId === 'string' &&
      typeof viewState.viewId === 'string' &&
      typeof viewState.anyFieldFilterValue === 'string' &&
      Array.isArray(viewState.recordFilters) &&
      Array.isArray(viewState.recordFilterGroups) &&
      Array.isArray(viewState.recordSorts))
  );
};
