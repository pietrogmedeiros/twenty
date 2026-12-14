export type PrecaturNotification = {
  id: string;
  titulo: string | null;
  tipo: string | null;
  texto: string | null;
  // Para onde o aviso leva ("link" é nome reservado no Twenty)
  caminho: string | null;
  autorNome: string | null;
  lidaEm: string | null;
  createdAt: string;
};

export type PrecaturNotificationsResult = {
  precaturNotifications: {
    enabled: boolean;
    unreadCount: number;
    items: PrecaturNotification[];
  };
};
