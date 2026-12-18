import { type PrecaturLocationKind } from '@/precatur-record-show-return/types/PrecaturLocationKind';
import { matchPath } from 'react-router-dom';
import { AppPath } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

export const getPrecaturLocationKind = (
  pathname: string,
): PrecaturLocationKind => {
  if (isDefined(matchPath(AppPath.RecordShowPage, pathname))) {
    return 'record-show';
  }

  if (isDefined(matchPath(AppPath.RecordIndexPage, pathname))) {
    return 'record-index';
  }

  return 'other';
};
