import { type ObjectRecord } from '@/object-record/types/ObjectRecord';

export type PrecaturMigracaoLoteStatus =
  | 'PENDENTE'
  | 'EM_ANDAMENTO'
  | 'CONCLUIDO'
  | 'COM_ERROS'
  | 'FALHOU';

export type PrecaturMigracaoLote = ObjectRecord & {
  name: string | null;
  numero: number | null;
  status: PrecaturMigracaoLoteStatus | null;
  funil: string | null;
  negociosTotal: number | null;
  negociosOk: number | null;
  negociosErro: number | null;
  comentarios: number | null;
  arquivos: number | null;
  arquivosErro: number | null;
  bytes: number | null;
  iniciadoEm: string | null;
  concluidoEm: string | null;
  erros: string | null;
};
