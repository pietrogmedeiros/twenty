import { getPrecaturStagesToValidate } from 'src/modules/precatur-stage-rules/utils/get-precatur-stages-to-validate.util';

const options = [
  'PRE_ANALISE_AUTOMATICA',
  'DIREITO_CREDITORIO',
  'DUE',
  'ANALISE_DEFINITIVA',
  'APROVADO',
  'COM_RESSALVAS',
  'REPROVADO',
].map((value, position) => ({ value, position }));
const outcomeStages = ['APROVADO', 'COM_RESSALVAS', 'REPROVADO', 'PERDIDO'];
const run = (currentValue: string | null, targetValue: string) =>
  getPrecaturStagesToValidate({
    options,
    currentValue,
    targetValue,
    outcomeStages,
  });

describe('getPrecaturStagesToValidate', () => {
  it('should accumulate skipped process stages when advancing', () => {
    expect(run('PRE_ANALISE_AUTOMATICA', 'ANALISE_DEFINITIVA')).toEqual([
      'DIREITO_CREDITORIO',
      'DUE',
      'ANALISE_DEFINITIVA',
    ]);
  });

  it('should only validate the outcome itself when deciding early', () => {
    expect(run('PRE_ANALISE_AUTOMATICA', 'APROVADO')).toEqual(['APROVADO']);
    expect(run('PRE_ANALISE_AUTOMATICA', 'REPROVADO')).toEqual(['REPROVADO']);
  });

  it('should validate the target stage when reopening from an outcome', () => {
    expect(run('APROVADO', 'DUE')).toEqual(['DUE']);
  });

  it('should allow going back between process stages', () => {
    expect(run('ANALISE_DEFINITIVA', 'DUE')).toEqual([]);
  });

  it('should not validate when the stage does not change', () => {
    expect(run('DUE', 'DUE')).toEqual([]);
  });

  describe('entry-only stages (Viabilidade do ente, before Novo Lead)', () => {
    const dealOptions = [
      'VIABILIDADE_ENTE',
      'NOVO_LEAD',
      'QUALIFICACAO',
      'JURIDICO_NO_PIPELINE',
      'PERDIDO',
    ].map((value, position) => ({ value, position }));
    const runDeal = (
      currentValue: string | null,
      targetValue: string,
      isCreate = false,
    ) =>
      getPrecaturStagesToValidate({
        options: dealOptions,
        currentValue,
        targetValue,
        outcomeStages,
        entryOnlyStages: ['VIABILIDADE_ENTE'],
        isCreate,
      });

    it('should validate the stage when moving back into it', () => {
      expect(runDeal('NOVO_LEAD', 'VIABILIDADE_ENTE')).toEqual([
        'VIABILIDADE_ENTE',
      ]);
      expect(runDeal('JURIDICO_NO_PIPELINE', 'VIABILIDADE_ENTE')).toEqual([
        'VIABILIDADE_ENTE',
      ]);
    });

    it('should validate the stage when reopening into it from an outcome', () => {
      expect(runDeal('PERDIDO', 'VIABILIDADE_ENTE')).toEqual([
        'VIABILIDADE_ENTE',
      ]);
    });

    it('should not validate a record created directly in it (Kanban "+")', () => {
      // Na criação o validador passa a primeira etapa como atual
      expect(runDeal('VIABILIDADE_ENTE', 'VIABILIDADE_ENTE', true)).toEqual([]);
      // Mesmo que a primeira etapa fosse outra
      expect(runDeal('NOVO_LEAD', 'VIABILIDADE_ENTE', true)).toEqual([]);
    });

    it('should not validate an edit that keeps the record in it', () => {
      expect(runDeal('VIABILIDADE_ENTE', 'VIABILIDADE_ENTE')).toEqual([]);
    });

    it('should never accumulate it on the way', () => {
      expect(runDeal(null, 'JURIDICO_NO_PIPELINE')).toEqual([
        'NOVO_LEAD',
        'QUALIFICACAO',
        'JURIDICO_NO_PIPELINE',
      ]);
      expect(runDeal('VIABILIDADE_ENTE', 'JURIDICO_NO_PIPELINE', true)).toEqual(
        ['NOVO_LEAD', 'QUALIFICACAO', 'JURIDICO_NO_PIPELINE'],
      );
      expect(runDeal('VIABILIDADE_ENTE', 'QUALIFICACAO')).toEqual([
        'NOVO_LEAD',
        'QUALIFICACAO',
      ]);
    });

    it('should keep the default behavior without entry-only stages', () => {
      expect(
        getPrecaturStagesToValidate({
          options: dealOptions,
          currentValue: 'NOVO_LEAD',
          targetValue: 'VIABILIDADE_ENTE',
          outcomeStages,
        }),
      ).toEqual([]);
    });
  });

  it('should accumulate from an empty stage', () => {
    expect(run(null, 'DUE')).toEqual([
      'PRE_ANALISE_AUTOMATICA',
      'DIREITO_CREDITORIO',
      'DUE',
    ]);
  });
});
