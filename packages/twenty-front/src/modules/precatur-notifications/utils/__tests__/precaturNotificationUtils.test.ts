import { buildPrecaturMyTasksPath } from '@/precatur-notifications/utils/buildPrecaturMyTasksPath';
import { formatPrecaturNotificationTime } from '@/precatur-notifications/utils/formatPrecaturNotificationTime';

describe('formatPrecaturNotificationTime', () => {
  const now = new Date('2026-12-15T15:00:00.000Z');

  it('should show recent times in a short way', () => {
    expect(
      formatPrecaturNotificationTime('2026-12-15T14:59:30.000Z', now),
    ).toBe('agora');
    expect(
      formatPrecaturNotificationTime('2026-12-15T14:55:00.000Z', now),
    ).toBe('há 5 min');
    expect(
      formatPrecaturNotificationTime('2026-12-15T12:00:00.000Z', now),
    ).toBe('há 3 h');
    expect(
      formatPrecaturNotificationTime('2026-12-14T12:00:00.000Z', now),
    ).toBe('ontem');
  });

  it('should show the day for older notifications', () => {
    expect(
      formatPrecaturNotificationTime('2026-12-10T12:00:00.000Z', now),
    ).toMatch(/^\d{2}\/12$/);
  });
});

describe('buildPrecaturMyTasksPath', () => {
  it('should filter the tasks by the logged person', () => {
    const path = buildPrecaturMyTasksPath('member-1');
    const searchParams = new URLSearchParams(path.split('?')[1]);

    expect(path.startsWith('/objects/tasks?')).toBe(true);
    expect(searchParams.get('filter[assignee][IS][selectedRecordIds][0]')).toBe(
      'member-1',
    );
  });
});
