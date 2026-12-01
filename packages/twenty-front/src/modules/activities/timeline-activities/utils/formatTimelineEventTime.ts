import { format, type Locale } from 'date-fns';

// Só a hora (ex.: "12:33"), no idioma do usuário. O dia aparece no separador
// do grupo, então repetir a data em cada evento só poluía a lista.
export const formatTimelineEventTime = (
  date: string | Date,
  locale?: Locale,
): string => {
  const parsedDate = new Date(date);

  if (Number.isNaN(parsedDate.getTime())) {
    return '';
  }

  return format(parsedDate, 'p', { locale });
};
