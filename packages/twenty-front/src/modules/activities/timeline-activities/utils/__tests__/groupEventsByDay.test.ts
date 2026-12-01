import { type TimelineActivity } from '@/activities/timeline-activities/types/TimelineActivity';
import { formatTimelineDayLabel } from '@/activities/timeline-activities/utils/formatTimelineDayLabel';
import { groupEventsByDay } from '@/activities/timeline-activities/utils/groupEventsByDay';

const event = (id: string, createdAt: string) =>
  ({ id, createdAt }) as unknown as TimelineActivity;

// Horários locais, sem "Z": o teste não depende do fuso da máquina
const events = [
  event('a', '2026-11-25T09:50:00'),
  event('b', '2026-11-27T11:54:00'),
  event('c', '2026-11-27T09:35:00'),
  event('d', '2026-11-26T23:59:00'),
];

describe('groupEventsByDay', () => {
  it('should create one group per day, most recent day first', () => {
    const grouped = groupEventsByDay(events);

    expect(grouped.map((group) => group.dayKey)).toEqual([
      '2026-11-27',
      '2026-11-26',
      '2026-11-25',
    ]);
  });

  it('should sort the events of a day from newest to oldest', () => {
    const [today] = groupEventsByDay(events);

    expect(today.items.map((item) => item.id)).toEqual(['b', 'c']);
  });

  it('should keep every event and skip invalid dates', () => {
    const grouped = groupEventsByDay([...events, event('x', 'not-a-date')]);

    expect(grouped.flatMap((group) => group.items)).toHaveLength(4);
  });
});

describe('formatTimelineDayLabel', () => {
  const now = new Date(2026, 10, 27, 15, 0);
  const labels = { todayLabel: 'Hoje', yesterdayLabel: 'Ontem' };

  it('should name today and yesterday', () => {
    expect(
      formatTimelineDayLabel({
        date: new Date(2026, 10, 27, 12),
        now,
        ...labels,
      }),
    ).toBe('Hoje');
    expect(
      formatTimelineDayLabel({
        date: new Date(2026, 10, 26, 12),
        now,
        ...labels,
      }),
    ).toBe('Ontem');
  });

  it('should write the day in full otherwise, with the year only when it differs', () => {
    expect(
      formatTimelineDayLabel({
        date: new Date(2026, 10, 25, 12),
        now,
        localeCode: 'pt-BR',
        ...labels,
      }),
    ).toBe('25 de novembro');
    expect(
      formatTimelineDayLabel({
        date: new Date(2025, 10, 25, 12),
        now,
        localeCode: 'pt-BR',
        ...labels,
      }),
    ).toBe('25 de novembro de 2025');
  });
});
