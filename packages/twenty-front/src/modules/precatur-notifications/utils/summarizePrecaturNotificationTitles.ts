import { type PrecaturNotification } from '@/precatur-notifications/types/PrecaturNotification';

// Resumo do aviso agrupado: títulos iguais viram um só, com a contagem
// ("Carlos mencionou você (3)"), do mais recente para o mais antigo
export const summarizePrecaturNotificationTitles = (
  notifications: PrecaturNotification[],
  limit: number,
): string[] => {
  const countByTitle = new Map<string, number>();

  [...notifications].reverse().forEach((notification) => {
    const title = notification.titulo ?? 'Nova notificação';

    countByTitle.set(title, (countByTitle.get(title) ?? 0) + 1);
  });

  return [...countByTitle.entries()]
    .slice(0, limit)
    .map(([title, count]) => (count > 1 ? `${title} (${count})` : title));
};
