import { type ObjectRecord } from '@/object-record/types/ObjectRecord';

export type PrecaturNotification = ObjectRecord & {
  name: string | null;
  tipo: string | null;
  texto: string | null;
  // Para onde o aviso leva ("link" é nome reservado no Twenty)
  caminho: string | null;
  objeto: string | null;
  registroId: string | null;
  autorNome: string | null;
  lidaEm: string | null;
  createdAt: string;
};
