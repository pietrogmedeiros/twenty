import { PRECATUR_OBJECTS_WITHOUT_RETURN } from '@/precatur-record-show-return/constants/PrecaturObjectsWithoutReturn';
import { matchPath } from 'react-router-dom';
import { AppPath } from 'twenty-shared/types';

export const isPrecaturObjectWithoutReturn = (pathname: string) => {
  const objectNameSingular = matchPath(AppPath.RecordShowPage, pathname)?.params
    .objectNameSingular;

  return PRECATUR_OBJECTS_WITHOUT_RETURN.includes(objectNameSingular ?? '');
};
