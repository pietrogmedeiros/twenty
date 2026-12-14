import { getPrecaturAdvisoryFields } from '@/precatur-stage-rules/utils/getPrecaturAdvisoryFields';
import { getPrecaturMissingRequiredFields } from '@/precatur-stage-rules/utils/getPrecaturMissingRequiredFields';
import { FieldMetadataType } from 'twenty-shared/types';

const stageOptions = [
  { value: 'JURIDICO', label: 'Jurídico', position: 0 },
  {
    value: 'PRE_ANALISE_FINALIZADA',
    label: 'Pré-análise finalizada',
    position: 1,
  },
  { value: 'PROPOSTA_ENVIADA', label: 'Proposta Enviada', position: 2 },
  { value: 'PERDIDO', label: 'Perdido', position: 3 },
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
  { name: 'telefone', type: FieldMetadataType.TEXT },
  { name: 'numeroPrecatorio', type: FieldMetadataType.TEXT },
  { name: 'propostaMaxima', type: FieldMetadataType.NUMBER },
];

const rule = (stageValue: string, requiredFieldNames: string[]) => ({
  stageFieldName: 'status',
  stageValue,
  requiredFieldNames,
});

const RULES = [
  rule('PRE_ANALISE_FINALIZADA', [
    'telefone',
    'aviso:numeroPrecatorio',
    'aviso:propostaMaxima',
  ]),
  rule('PROPOSTA_ENVIADA', ['propostaMaxima', 'aviso:numeroPrecatorio']),
];

describe('getPrecaturAdvisoryFields', () => {
  it('should flag the empty advisory fields of every stage ahead', () => {
    const advisory = getPrecaturAdvisoryFields({
      rules: RULES,
      fields,
      record: { status: 'JURIDICO', telefone: null },
    });

    expect([...advisory.entries()]).toEqual([
      ['numeroPrecatorio', 'Pré-análise finalizada'],
      ['propostaMaxima', 'Pré-análise finalizada'],
    ]);
  });

  it('should keep flagging an advisory field cited by a later stage', () => {
    const advisory = getPrecaturAdvisoryFields({
      rules: RULES,
      fields,
      record: { status: 'PRE_ANALISE_FINALIZADA', numeroPrecatorio: '' },
    });

    expect([...advisory.entries()]).toEqual([
      ['numeroPrecatorio', 'Proposta Enviada'],
    ]);
  });

  it('should not flag filled fields nor fields once in an outcome stage', () => {
    expect(
      getPrecaturAdvisoryFields({
        rules: RULES,
        fields,
        record: {
          status: 'JURIDICO',
          numeroPrecatorio: '0001',
          propostaMaxima: 0,
        },
      }).size,
    ).toBe(0);
    expect(
      getPrecaturAdvisoryFields({
        rules: RULES,
        fields,
        record: { status: 'PERDIDO' },
      }).size,
    ).toBe(0);
  });

  it('should never turn an advisory item into a required one', () => {
    const missing = getPrecaturMissingRequiredFields({
      rules: RULES,
      fields,
      record: { status: 'JURIDICO', telefone: '27999999999' },
    });

    // Pré-análise finalizada cumprida (só avisos vazios): vale a Proposta
    expect([...missing.entries()]).toEqual([
      ['propostaMaxima', 'Proposta Enviada'],
    ]);
  });
});
