const MINUTE_IN_MS = 60 * 1000;
const HOUR_IN_MS = 60 * MINUTE_IN_MS;
const DAY_IN_MS = 24 * HOUR_IN_MS;

// "agora", "há 5 min", "há 3 h", "ontem", "12/12"
export const formatPrecaturNotificationTime = (
  createdAt: string,
  now: Date,
) => {
  const date = new Date(createdAt);
  const elapsed = now.getTime() - date.getTime();

  if (elapsed < MINUTE_IN_MS) {
    return 'agora';
  }

  if (elapsed < HOUR_IN_MS) {
    return `há ${Math.floor(elapsed / MINUTE_IN_MS)} min`;
  }

  if (elapsed < DAY_IN_MS) {
    return `há ${Math.floor(elapsed / HOUR_IN_MS)} h`;
  }

  const yesterday = new Date(now);

  yesterday.setDate(yesterday.getDate() - 1);

  if (date.toDateString() === yesterday.toDateString()) {
    return 'ontem';
  }

  return date.toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit' });
};
