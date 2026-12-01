import { getPrecaturMissingDocumentsByStage } from 'src/modules/precatur-document-reminders/utils/get-precatur-missing-documents-by-stage.util';

const labels = new Map([
  ['DOCUMENTO_PESSOAL', 'Documento pessoal'],
  ['PROCESSO_PRECATORIO', 'Processo do precatório'],
]);

const ruleItemsByStage = [
  { label: 'a Due', items: ['documento:DOCUMENTO_PESSOAL'] },
  {
    label: 'a Análise definitiva',
    items: ['documento:PROCESSO_PRECATORIO'],
  },
];

const run = (presentDocumentTypes: string[]) =>
  getPrecaturMissingDocumentsByStage({
    ruleItemsByStage,
    record: {},
    presentDocumentTypes: new Set(presentDocumentTypes),
    documentTypeLabelByValue: labels,
  });

describe('getPrecaturMissingDocumentsByStage', () => {
  it('should group what is missing by the stage that requires it', () => {
    expect(run([])).toEqual([
      { label: 'a Due', missing: ['Documento pessoal'] },
      { label: 'a Análise definitiva', missing: ['Processo do precatório'] },
    ]);
  });

  it('should drop the stages that have nothing missing', () => {
    expect(run(['DOCUMENTO_PESSOAL'])).toEqual([
      { label: 'a Análise definitiva', missing: ['Processo do precatório'] },
    ]);
  });

  it('should return nothing once every document is in the folder', () => {
    expect(run(['DOCUMENTO_PESSOAL', 'PROCESSO_PRECATORIO'])).toEqual([]);
  });

  it('should list a document required by two stages only once', () => {
    expect(
      getPrecaturMissingDocumentsByStage({
        ruleItemsByStage: [
          { label: 'a Due', items: ['documento:DOCUMENTO_PESSOAL'] },
          {
            label: 'a Análise definitiva',
            items: [
              'documento:DOCUMENTO_PESSOAL',
              'documento:PROCESSO_PRECATORIO',
            ],
          },
        ],
        record: {},
        presentDocumentTypes: new Set(),
        documentTypeLabelByValue: labels,
      }),
    ).toEqual([
      { label: 'a Due', missing: ['Documento pessoal'] },
      { label: 'a Análise definitiva', missing: ['Processo do precatório'] },
    ]);
  });
});
