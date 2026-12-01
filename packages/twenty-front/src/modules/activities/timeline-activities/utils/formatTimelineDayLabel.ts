import { getLocalDayKey } from '@/activities/timeline-activities/utils/groupEventsByDay';

type FormatTimelineDayLabelArgs = {
  date: Date;
  now?: Date;
  localeCode?: string;
  todayLabel: string;
  yesterdayLabel: string;
};

// "Hoje", "Ontem" ou o dia por extenso ("25 de novembro"; com o ano quando
// não é o ano corrente).
export const formatTimelineDayLabel = ({
  date,
  now = new Date(),
  localeCode,
  todayLabel,
  yesterdayLabel,
}: FormatTimelineDayLabelArgs) => {
  const dayKey = getLocalDayKey(date);

  if (dayKey === getLocalDayKey(now)) {
    return todayLabel;
  }

  const yesterday = new Date(
    now.getFullYear(),
    now.getMonth(),
    now.getDate() - 1,
  );

  if (dayKey === getLocalDayKey(yesterday)) {
    return yesterdayLabel;
  }

  return new Intl.DateTimeFormat(localeCode, {
    day: 'numeric',
    month: 'long',
    ...(date.getFullYear() !== now.getFullYear() ? { year: 'numeric' } : {}),
  }).format(date);
};
