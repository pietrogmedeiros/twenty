import { PRECATUR_YEAR_FIELD_NAMES } from '@/precatur-fields/constants/PrecaturYearFieldNames';

export const isPrecaturYearField = (fieldName: string) =>
  PRECATUR_YEAR_FIELD_NAMES.includes(fieldName);
