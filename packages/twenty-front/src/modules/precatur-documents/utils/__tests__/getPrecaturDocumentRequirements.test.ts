import { getPrecaturDocumentRequirements } from '@/precatur-documents/utils/getPrecaturDocumentRequirements';

const stageOptions = [
  {
    value: 'PRE_ANALISE_FINALIZADA',
    label: 'Pré-análise finalizada',
    position: 2,
  },
  { value: 'DUE', label: 'Due', position: 3 },
  { value: 'ANALISE_DEFINITIVA', label: 'Análise Definitiva', position: 4 },
  { value: 'APROVADO', label: 'Aprovado', position: 5 },
  { value: 'COM_RESSALVAS', label: 'Com ressalvas', position: 6 },
  { value: 'REPROVADO', label: 'Reprovado', position: 7 },
];

const rule = (stageValue: string, requiredFieldNames: string[]) => ({
  stageFieldName: 'status',
  stageValue,
  requiredFieldNames,
});

const rules = [
  rule('DUE', ['documento:DOCUMENTO_PESSOAL']),
  {
    stageFieldName: 'status',
    stageValue: 'ANALISE_DEFINITIVA',
    requiredFieldNames: [
      'documento:ESPELHO_FISCAL_SE_CERTIDAO_POSITIVA',
      'documento:PROCESSO_PRECATORIO',
    ],
  },
  {
    stageFieldName: 'status',
    stageValue: 'APROVADO',
    requiredFieldNames: [
      'documento:PROCESSO_PRECATORIO',
      'documento:OFICIO_REQUISITORIO',
      'documento:CERTIDAO_CIVIL_SE_CASADO',
    ],
  },
];

const documentTypes = [
  'DOCUMENTO_PESSOAL',
  'PROCESSO_PRECATORIO',
  'OFICIO_REQUISITORIO',
  'ESPELHO_FISCAL',
  'CERTIDAO_CIVIL',
  'CONTRATO_CESSAO',
  'PETICAO',
];

const run = ({
  currentStage = 'ANALISE_DEFINITIVA' as string | null,
  present = [] as string[],
  analysisRecord = {} as Record<string, unknown>,
  civilStatus = null as string | null,
  hasPrecatorioNumber = null as boolean | null,
  stageRules = rules as ReturnType<typeof rule>[],
} = {}) =>
  getPrecaturDocumentRequirements({
    documentTypes,
    presentTypes: new Set(present),
    rules: stageRules,
    stageFieldName: 'status',
    stageOptions,
    currentStage,
    analysisRecord,
    civilStatus,
    hasPrecatorioNumber,
    laterNotes: { CONTRATO_CESSAO: 'depois do Fechado' },
  });

describe('getPrecaturDocumentRequirements', () => {
  it('should flag in red only what the next stage (approval) needs', () => {
    const { byType, blockingStageLabel } = run({
      present: ['DOCUMENTO_PESSOAL', 'PROCESSO_PRECATORIO'],
    });

    expect(blockingStageLabel).toBe('Aprovado');
    expect(byType.get('OFICIO_REQUISITORIO')).toEqual({
      state: 'blocking',
      note: 'required for Aprovado',
    });
    expect(byType.get('DOCUMENTO_PESSOAL')?.state).toBe('filled');
    expect(byType.get('PETICAO')).toEqual({ state: 'optional', note: null });
    expect(byType.get('CONTRATO_CESSAO')).toEqual({
      state: 'optional',
      note: 'depois do Fechado',
    });
  });

  it('should leave documents of a further stage as "later"', () => {
    const { byType, blockingStageLabel } = run({
      currentStage: 'PRE_ANALISE_FINALIZADA',
    });

    expect(blockingStageLabel).toBe('Due');
    expect(byType.get('DOCUMENTO_PESSOAL')?.state).toBe('blocking');
    expect(byType.get('PROCESSO_PRECATORIO')).toEqual({
      state: 'later',
      note: 'required for Análise Definitiva',
    });
  });

  it('should move the red to the next stage once the current one is complete', () => {
    const { byType, blockingStageLabel } = run({
      currentStage: 'PRE_ANALISE_FINALIZADA',
      present: ['DOCUMENTO_PESSOAL'],
    });

    expect(blockingStageLabel).toBe('Análise Definitiva');
    expect(byType.get('PROCESSO_PRECATORIO')?.state).toBe('blocking');
    expect(byType.get('OFICIO_REQUISITORIO')?.state).toBe('later');
  });

  it('should apply the conditional documents only when the condition holds', () => {
    const single = run({ civilStatus: 'SOLTEIRO' }).byType;

    expect(single.get('CERTIDAO_CIVIL')).toEqual({
      state: 'optional',
      note: 'only if married or in a common-law union',
    });
    expect(single.get('ESPELHO_FISCAL')).toEqual({
      state: 'optional',
      note: 'only if there is a positive certificate',
    });

    expect(
      run({ civilStatus: 'CASADO' }).byType.get('CERTIDAO_CIVIL')?.state,
    ).toBe('blocking');
    expect(
      run({
        currentStage: 'DUE',
        present: ['DOCUMENTO_PESSOAL'],
        analysisRecord: { situacaoCertidaoUniao: 'POSITIVA' },
      }).byType.get('ESPELHO_FISCAL')?.state,
    ).toBe('blocking');
  });

  it('should waive the precatório process in Due only for a credit without precatório number', () => {
    const dueRules = [
      rule('DUE', [
        'documento:DOCUMENTO_PESSOAL',
        'documento:PROCESSO_PRECATORIO_SE_TEM_NUMERO',
      ]),
      rule('ANALISE_DEFINITIVA', ['documento:PROCESSO_PRECATORIO']),
    ];
    const atPreAnalysis = (hasPrecatorioNumber: boolean | null) =>
      run({
        currentStage: 'PRE_ANALISE_FINALIZADA',
        present: ['DOCUMENTO_PESSOAL'],
        hasPrecatorioNumber,
        stageRules: dueRules,
      });

    expect(atPreAnalysis(false).blockingStageLabel).toBe('Análise Definitiva');
    expect(atPreAnalysis(true).blockingStageLabel).toBe('Due');
    // Ainda carregando: continua exigido
    expect(atPreAnalysis(null).blockingStageLabel).toBe('Due');
  });

  it('should block nothing once the analysis reached an outcome or does not exist', () => {
    expect(run({ currentStage: 'APROVADO' }).blockingStageLabel).toBeNull();
    expect(run({ currentStage: null }).hasStagesAhead).toBe(false);
    expect(
      run({ currentStage: null }).byType.get('OFICIO_REQUISITORIO')?.state,
    ).toBe('optional');
  });
  it('should summarize every missing type the rule requires, even without a row', () => {
    const { byType, blockingDocumentTypes, requiredDocumentTypes } = run({
      present: ['DOCUMENTO_PESSOAL', 'PROCESSO_PRECATORIO'],
      stageRules: [
        ...rules,
        rule('APROVADO', [
          'documento:OFICIO_REQUISITORIO',
          'documento:OUTRO',
          'documento:TIPO_NOVO',
        ]),
      ],
    });

    expect(blockingDocumentTypes).toEqual([
      'OFICIO_REQUISITORIO',
      'OUTRO',
      'TIPO_NOVO',
    ]);
    expect(requiredDocumentTypes).toEqual(
      expect.arrayContaining(['OUTRO', 'TIPO_NOVO']),
    );
    expect(byType.get('TIPO_NOVO')).toEqual({
      state: 'blocking',
      note: 'required for Aprovado',
    });
  });

  it('should keep the last duplicate rule and ignore other stage fields, like the server', () => {
    const { byType, blockingStageLabel, blockingDocumentTypes } = run({
      currentStage: 'PRE_ANALISE_FINALIZADA',
      stageRules: [
        rule('DUE', ['documento:DOCUMENTO_PESSOAL']),
        rule('DUE', ['documento:PETICAO']),
        {
          stageFieldName: 'outraEtapa',
          stageValue: 'DUE',
          requiredFieldNames: ['documento:CONTRATO_CESSAO'],
        },
      ],
    });

    expect(blockingStageLabel).toBe('Due');
    expect(blockingDocumentTypes).toEqual(['PETICAO']);
    expect(byType.get('DOCUMENTO_PESSOAL')?.state).toBe('optional');
    expect(byType.get('CONTRATO_CESSAO')?.state).toBe('optional');
  });
});
