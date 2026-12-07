import { type FieldMetadataItemOption } from '@/object-metadata/types/FieldMetadataItem';
import { groupPrecaturDocumentsBySection } from '@/precatur-documents/utils/groupPrecaturDocumentsBySection';

const option = (value: string, label: string, position: number) =>
  ({
    id: value,
    value,
    label,
    color: 'gray',
    position,
  }) as FieldMetadataItemOption;

const documentTypeOptions = [
  option('DOCUMENTO_PESSOAL', 'Documento pessoal', 0),
  option('COMPROVANTE_RESIDENCIA', 'Comprovante de residência', 1),
  option('CERTIDAO_CIVIL', 'Certidão civil', 2),
  option('PROCESSO_PRECATORIO', 'Processo do precatório', 3),
  option('CALCULO', 'Cálculo', 4),
  option('CALCULO_HOMOLOGADO', 'Cálculo homologado', 5),
  option('CERTIDAO', 'Certidão (fiscal/judicial)', 6),
  option('PARECER_JURIDICO', 'Parecer jurídico', 7),
  option('OUTRO', 'Outro', 8),
];

const file = (id: string, tipoDocumento: string | null) => ({
  id,
  tipoDocumento,
});

describe('groupPrecaturDocumentsBySection', () => {
  it('should list the expected documents of each area even with no files', () => {
    const { sections, others } = groupPrecaturDocumentsBySection(
      [],
      documentTypeOptions,
    );

    const personal = sections.find(
      (section) => section.key === 'comercial-documentos-pessoais',
    );

    expect(personal?.area).toBe('Comercial');
    expect(personal?.items.map((item) => item.label)).toEqual([
      'Documento pessoal',
      'Comprovante de residência',
      'Certidão civil',
    ]);
    expect(personal?.filledCount).toBe(0);
    expect(others).toEqual([]);
  });

  it('should fill an item and count the block when a typed file is attached', () => {
    const { sections } = groupPrecaturDocumentsBySection(
      [file('a', 'DOCUMENTO_PESSOAL'), file('b', 'DOCUMENTO_PESSOAL')],
      documentTypeOptions,
    );

    const personal = sections.find(
      (section) => section.key === 'comercial-documentos-pessoais',
    );

    expect(personal?.items[0].attachments).toHaveLength(2);
    expect(personal?.filledCount).toBe(1);
  });

  it('should order the blocks by area and stage, skipping blocks with no active type', () => {
    const { sections } = groupPrecaturDocumentsBySection(
      [],
      documentTypeOptions,
    );

    // "juridico-due" (certidões por tipo) não tem opção ativa neste teste
    expect(sections.map((section) => [section.key, section.area])).toEqual([
      ['comercial-documentos-pessoais', 'Comercial'],
      ['comercial-due', 'Comercial'],
      ['juridico-pre-analise', 'Jurídico'],
      ['juridico-analise-definitiva', 'Jurídico'],
    ]);
  });

  it('should send untyped, "Outro", unknown and generic types to others', () => {
    const { sections, others } = groupPrecaturDocumentsBySection(
      [
        file('a', null),
        file('b', 'OUTRO'),
        file('c', 'TIPO_QUE_NAO_EXISTE'),
        file('d', 'CALCULO_HOMOLOGADO'),
        file('e', 'CALCULO'),
        file('f', 'CERTIDAO'),
      ],
      documentTypeOptions,
    );

    expect(others.map((attachment) => attachment.id)).toEqual([
      'a',
      'b',
      'c',
      'e',
      'f',
    ]);
    expect(
      sections
        .flatMap((section) => section.items)
        .flatMap((item) => item.attachments)
        .map((attachment) => attachment.id),
    ).toEqual(['d']);
  });

  it('should skip document types that are not active in the workspace', () => {
    const { sections } = groupPrecaturDocumentsBySection(
      [],
      documentTypeOptions.filter((item) => item.value !== 'CALCULO_HOMOLOGADO'),
    );

    expect(
      sections
        .flatMap((section) => section.items)
        .some((item) => item.value === 'CALCULO_HOMOLOGADO'),
    ).toBe(false);
  });
  it('should give a row to required types that have no block on screen', () => {
    const { requiredOthers, others } = groupPrecaturDocumentsBySection(
      [file('a', 'OUTRO'), file('b', 'TIPO_NOVO'), file('c', null)],
      documentTypeOptions.filter((item) => item.value !== 'CALCULO'),
      ['OUTRO', 'TIPO_NOVO', 'CALCULO', 'DOCUMENTO_PESSOAL'],
    );

    expect(
      requiredOthers.map((item) => [
        item.value,
        item.label,
        item.attachments.map((attachment) => attachment.id),
      ]),
    ).toEqual([
      ['OUTRO', 'Outro', ['a']],
      ['TIPO_NOVO', 'TIPO_NOVO', ['b']],
      ['CALCULO', 'CALCULO', []],
    ]);
    expect(others.map((attachment) => attachment.id)).toEqual(['c']);
  });

  it('should not lose files of a block type whose option was deactivated', () => {
    const { others } = groupPrecaturDocumentsBySection(
      [file('a', 'CALCULO_HOMOLOGADO')],
      documentTypeOptions.filter((item) => item.value !== 'CALCULO_HOMOLOGADO'),
    );

    expect(others.map((attachment) => attachment.id)).toEqual(['a']);
  });
});
