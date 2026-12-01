import { type TimelineActivity } from '@/activities/timeline-activities/types/TimelineActivity';
import { isDefined } from 'twenty-shared/utils';

export type EventDayGroup = {
  // Dia no fuso do usuário, "AAAA-MM-DD" (serve de chave)
  dayKey: string;
  // Meio-dia local do dia: evita virar o dia por causa de horário de verão
  date: Date;
  items: TimelineActivity[];
};

const pad = (value: number) => value.toString().padStart(2, '0');

export const getLocalDayKey = (date: Date) =>
  `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

// Um grupo por dia (o mais recente primeiro) e, dentro do dia, os eventos do
// mais recente para o mais antigo.
export const groupEventsByDay = (events: TimelineActivity[]) => {
  const groups: EventDayGroup[] = [];

  for (const event of events) {
    const createdAt = new Date(event.createdAt);

    if (Number.isNaN(createdAt.getTime())) {
      continue;
    }

    const dayKey = getLocalDayKey(createdAt);
    const matchingGroup = groups.find((group) => group.dayKey === dayKey);

    if (isDefined(matchingGroup)) {
      matchingGroup.items.push(event);
    } else {
      groups.push({
        dayKey,
        date: new Date(
          createdAt.getFullYear(),
          createdAt.getMonth(),
          createdAt.getDate(),
          12,
        ),
        items: [event],
      });
    }
  }

  for (const group of groups) {
    group.items.sort(
      (a, b) =>
        new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime(),
    );
  }

  return groups.sort((a, b) => b.date.getTime() - a.date.getTime());
};
