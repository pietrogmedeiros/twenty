import { type PrecaturMigracaoLote } from '@/precatur-migracao/types/PrecaturMigracaoLote';
import {
  type PrecaturMigracaoResumo,
  type PrecaturMigracaoSituacao,
} from '@/precatur-migracao/types/PrecaturMigracaoResumo';
import { isDefined } from 'twenty-shared/utils';

const PROCESSED_STATUSES = new Set(['CONCLUIDO', 'COM_ERROS', 'FALHOU']);

const toNumber = (value: number | null | undefined) =>
  typeof value === 'number' && Number.isFinite(value) ? value : 0;

const toTime = (value: string | null | undefined) => {
  if (!isDefined(value)) {
    return null;
  }

  const time = new Date(value).getTime();

  return Number.isNaN(time) ? null : time;
};

const getSituacao = (
  lotes: PrecaturMigracaoLote[],
  lotesProcessados: number,
): PrecaturMigracaoSituacao => {
  if (lotes.length === 0) {
    return 'SEM_LOTES';
  }

  if (lotes.some((lote) => lote.status === 'EM_ANDAMENTO')) {
    return 'EM_ANDAMENTO';
  }

  if (lotesProcessados === lotes.length) {
    return 'CONCLUIDA';
  }

  // Lotes já processados e outros pendentes, sem nenhum rodando: o script parou
  return lotesProcessados > 0 ? 'PAUSADA' : 'NAO_INICIADA';
};

// Resumo da migração a partir dos lotes que o script grava. Os lotes são
// criados todos de uma vez como PENDENTE, então o total já é o planejado.
export const summarizePrecaturMigracao = (
  lotes: PrecaturMigracaoLote[],
): PrecaturMigracaoResumo => {
  const processados = lotes.filter((lote) =>
    PROCESSED_STATUSES.has(lote.status ?? ''),
  );

  const soma = (campo: keyof PrecaturMigracaoLote, lista = lotes) =>
    lista.reduce(
      (total, lote) => total + toNumber(lote[campo] as number | null),
      0,
    );

  const inicios = lotes
    .map((lote) => toTime(lote.iniciadoEm))
    .filter(isDefined);
  const atualizacoes = lotes
    .flatMap((lote) => [toTime(lote.iniciadoEm), toTime(lote.concluidoEm)])
    .filter(isDefined);

  const iniciadoEm = inicios.length > 0 ? Math.min(...inicios) : null;
  const ultimaAtualizacao =
    atualizacoes.length > 0 ? Math.max(...atualizacoes) : null;

  const negociosTotal = soma('negociosTotal');
  const negociosProcessados =
    soma('negociosOk', processados) + soma('negociosErro', processados);

  // Ritmo médio dos lotes já processados, projetado para os negócios restantes
  const situacao = getSituacao(lotes, processados.length);
  let previsaoTermino: Date | null = null;

  if (
    situacao === 'EM_ANDAMENTO' &&
    isDefined(iniciadoEm) &&
    isDefined(ultimaAtualizacao) &&
    negociosProcessados > 0 &&
    ultimaAtualizacao > iniciadoEm
  ) {
    const msPorNegocio = (ultimaAtualizacao - iniciadoEm) / negociosProcessados;
    const restantes = Math.max(negociosTotal - negociosProcessados, 0);

    previsaoTermino = new Date(ultimaAtualizacao + restantes * msPorNegocio);
  }

  return {
    situacao,
    lotesTotal: lotes.length,
    lotesProcessados: processados.length,
    lotesComErro: lotes.filter(
      (lote) => lote.status === 'COM_ERROS' || lote.status === 'FALHOU',
    ).length,
    loteAtual: lotes.find((lote) => lote.status === 'EM_ANDAMENTO') ?? null,
    negociosTotal,
    negociosOk: soma('negociosOk'),
    negociosErro: soma('negociosErro'),
    comentarios: soma('comentarios'),
    arquivos: soma('arquivos'),
    arquivosErro: soma('arquivosErro'),
    bytes: soma('bytes'),
    iniciadoEm: isDefined(iniciadoEm) ? new Date(iniciadoEm) : null,
    ultimaAtualizacao: isDefined(ultimaAtualizacao)
      ? new Date(ultimaAtualizacao)
      : null,
    previsaoTermino,
  };
};
