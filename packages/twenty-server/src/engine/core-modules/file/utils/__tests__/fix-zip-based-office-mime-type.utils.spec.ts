import { fixZipBasedOfficeMimeType } from 'src/engine/core-modules/file/utils/fix-zip-based-office-mime-type.utils';

const DOCX =
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document';

describe('fixZipBasedOfficeMimeType', () => {
  it('troca zip genérico pelo tipo do Office conforme a extensão', () => {
    expect(
      fixZipBasedOfficeMimeType({
        mimeType: 'application/zip',
        filename: 'files-field/7c1f0d7e-0000-4000-8000-000000000000.docx',
      }),
    ).toBe(DOCX);
    expect(
      fixZipBasedOfficeMimeType({
        mimeType: 'application/x-zip-compressed',
        filename: 'Planilha.XLSX',
      }),
    ).toBe('application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
    expect(
      fixZipBasedOfficeMimeType({
        mimeType: 'application/zip',
        filename: 'minuta.odt',
      }),
    ).toBe('application/vnd.oasis.opendocument.text');
  });

  it('mantém zip de verdade e outros tipos', () => {
    expect(
      fixZipBasedOfficeMimeType({
        mimeType: 'application/zip',
        filename: 'documentos.zip',
      }),
    ).toBe('application/zip');
    expect(
      fixZipBasedOfficeMimeType({
        mimeType: 'application/zip',
        filename: 'sem-extensao',
      }),
    ).toBe('application/zip');
    expect(
      fixZipBasedOfficeMimeType({
        mimeType: 'application/pdf',
        filename: 'arquivo.docx',
      }),
    ).toBe('application/pdf');
    expect(
      fixZipBasedOfficeMimeType({ mimeType: DOCX, filename: 'arquivo.docx' }),
    ).toBe(DOCX);
  });
});
