import { getPrecaturMissingRequiredFields } from '@/precatur-stage-rules/utils/getPrecaturMissingRequiredFields';
import { getPrecaturStagesAhead } from '@/precatur-stage-rules/utils/getPrecaturNextStageOption';
import { FieldMetadataType } from 'twenty-shared/types';

const stageOptions = [
  { value: 'PRE_ANALISE', label: 'Pré-análise', position: 0 },
  { value: 'DUE', label: 'Due', position: 1 },
  { value: 'ANALISE_DEFINITIVA', label: 'Análise Definitiva', position: 2 },
  { value: 'APROVADO', label: 'Aprovado', position: 3 },
  { value: 'COM_RESSALVAS', label: 'Com ressalvas', position: 4 },
  { value: 'REPROVADO', label: 'Reprovado', position: 5 },
];

const fields = [
  {
    name: 'status',
    type: FieldMetadataType.SELECT,
    options: stageOptions.map((option) => ({
      ...option,
      id: option.value,
      color: 'gray' as const,
    })),
  },
  { name: 'parecer', type: FieldMetadataType.TEXT },
  { name: 'valorFace', type: FieldMetadataType.NUMBER },
  { name: 'motivoReprovacao', type: FieldMetadataType.TEXT },
];

const rule = (
  stageValue: string,
  requiredFieldNames: string[],
  stageFieldName = 'status',
) => ({ stageFieldName, stageValue, requiredFieldNames });

describe('getPrecaturStagesAhead', () => {
  it('should list the process stages ahead and then the approval', () => {
    expect(
      getPrecaturStagesAhead({
        options: stageOptions,
        currentValue: 'DUE',
      }).map((stage) => stage.value),
    ).toEqual(['ANALISE_DEFINITIVA', 'APROVADO']);
  });

  it('should list nothing once in an outcome stage or without a stage', () => {
    expect(
      getPrecaturStagesAhead({
        options: stageOptions,
        currentValue: 'APROVADO',
      }),
    ).toEqual([]);
    expect(
      getPrecaturStagesAhead({ options: stageOptions, currentValue: null }),
    ).toEqual([]);
  });
});

describe('getPrecaturMissingRequiredFields', () => {
  it('should flag the fields the approval requires when no process stage is left', () => {
    const missing = getPrecaturMissingRequiredFields({
      rules: [
        rule('APROVADO', ['parecer', 'documento:OFICIO_REQUISITORIO']),
        rule('REPROVADO', ['motivoReprovacao']),
      ],
      fields,
      record: { status: 'ANALISE_DEFINITIVA', parecer: null },
    });

    expect([...missing.entries()]).toEqual([['parecer', 'Aprovado']]);
  });

  it('should flag the first stage ahead that still misses something', () => {
    const missing = getPrecaturMissingRequiredFields({
      rules: [rule('DUE', ['valorFace']), rule('APROVADO', ['parecer'])],
      fields,
      record: { status: 'PRE_ANALISE', valorFace: 10, parecer: '' },
    });

    expect([...missing.entries()]).toEqual([['parecer', 'Aprovado']]);
  });

  it('should keep the last duplicate rule and ignore rules of other stage fields', () => {
    const missing = getPrecaturMissingRequiredFields({
      rules: [
        rule('DUE', ['parecer']),
        rule('DUE', ['valorFace']),
        rule('DUE', ['motivoReprovacao'], 'outraEtapa'),
      ],
      fields,
      record: { status: 'PRE_ANALISE' },
    });

    expect([...missing.entries()]).toEqual([['valorFace', 'Due']]);
  });
});
