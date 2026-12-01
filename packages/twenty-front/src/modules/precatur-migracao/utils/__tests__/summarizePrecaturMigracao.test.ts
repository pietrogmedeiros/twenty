import { type PrecaturMigracaoLote } from '@/precatur-migracao/types/PrecaturMigracaoLote';
import { summarizePrecaturMigracao } from '@/precatur-migracao/utils/summarizePrecaturMigracao';

const lote = (
  numero: number,
  overrides: Partial<PrecaturMigracaoLote> = {},
): PrecaturMigracaoLote => ({
  id: `lote-${numero}`,
  __typename: 'LoteMigracao',
  name: `Lote ${numero}`,
  numero,
  status: 'PENDENTE',
  funil: 'Pipeline padrão',
  negociosTotal: 50,
  negociosOk: 0,
  negociosErro: 0,
  comentarios: 0,
  arquivos: 0,
  arquivosErro: 0,
  bytes: 0,
  iniciadoEm: null,
  concluidoEm: null,
  erros: null,
  ...overrides,
});

describe('summarizePrecaturMigracao', () => {
  it('should report no batches when the script has not planned any', () => {
    expect(summarizePrecaturMigracao([]).situacao).toBe('SEM_LOTES');
  });

  it('should report not started when every batch is pending', () => {
    const resumo = summarizePrecaturMigracao([lote(1), lote(2)]);

    expect(resumo.situacao).toBe('NAO_INICIADA');
    expect(resumo.negociosTotal).toBe(100);
    expect(resumo.previsaoTermino).toBeNull();
  });

  it('should sum the batches and estimate the end while running', () => {
    const resumo = summarizePrecaturMigracao([
      lote(1, {
        status: 'CONCLUIDO',
        negociosOk: 50,
        comentarios: 30,
        arquivos: 200,
        bytes: 1000,
        iniciadoEm: '2026-12-01T10:00:00.000Z',
        concluidoEm: '2026-12-01T10:10:00.000Z',
      }),
      lote(2, {
        status: 'EM_ANDAMENTO',
        iniciadoEm: '2026-12-01T10:10:00.000Z',
      }),
      lote(3),
    ]);

    expect(resumo.situacao).toBe('EM_ANDAMENTO');
    expect(resumo.loteAtual?.numero).toBe(2);
    expect(resumo.lotesProcessados).toBe(1);
    expect(resumo.negociosOk).toBe(50);
    expect(resumo.arquivos).toBe(200);
    expect(resumo.bytes).toBe(1000);
    // 50 negócios em 10 min; faltam 100 negócios: mais 20 min
    expect(resumo.previsaoTermino?.toISOString()).toBe(
      '2026-12-01T10:30:00.000Z',
    );
  });

  it('should report paused when batches stopped halfway', () => {
    const resumo = summarizePrecaturMigracao([
      lote(1, { status: 'COM_ERROS', negociosOk: 48, negociosErro: 2 }),
      lote(2),
    ]);

    expect(resumo.situacao).toBe('PAUSADA');
    expect(resumo.lotesComErro).toBe(1);
    expect(resumo.negociosErro).toBe(2);
  });

  it('should report finished when every batch was processed', () => {
    const resumo = summarizePrecaturMigracao([
      lote(1, { status: 'CONCLUIDO' }),
      lote(2, { status: 'FALHOU' }),
    ]);

    expect(resumo.situacao).toBe('CONCLUIDA');
    expect(resumo.lotesComErro).toBe(1);
  });
});
