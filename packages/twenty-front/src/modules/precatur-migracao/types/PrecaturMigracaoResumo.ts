import { type PrecaturMigracaoLote } from '@/precatur-migracao/types/PrecaturMigracaoLote';

export type PrecaturMigracaoSituacao =
  | 'SEM_LOTES'
  | 'NAO_INICIADA'
  | 'EM_ANDAMENTO'
  | 'PAUSADA'
  | 'CONCLUIDA';

export type PrecaturMigracaoResumo = {
  situacao: PrecaturMigracaoSituacao;
  lotesTotal: number;
  lotesProcessados: number;
  lotesComErro: number;
  loteAtual: PrecaturMigracaoLote | null;
  negociosTotal: number;
  negociosOk: number;
  negociosErro: number;
  comentarios: number;
  arquivos: number;
  arquivosErro: number;
  bytes: number;
  iniciadoEm: Date | null;
  ultimaAtualizacao: Date | null;
  previsaoTermino: Date | null;
};
