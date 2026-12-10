import { getPrecaturMissingDocuments } from 'src/modules/precatur-documents/utils/get-precatur-missing-documents.util';

const documentTypeLabelByValue = new Map([
  ['PROCESSO_PRECATORIO', 'Processo de precatório'],
  ['DOCUMENTO_PESSOAL', 'Documento pessoal'],
  ['ESPELHO_FISCAL', 'Espelho fiscal'],
]);

describe('getPrecaturMissingDocuments', () => {
  it('should list required document types that are not in the folder', () => {
    expect(
      getPrecaturMissingDocuments({
        ruleItems: [
          'numeroProcesso',
          'documento:PROCESSO_PRECATORIO',
          'documento:DOCUMENTO_PESSOAL',
        ],
        record: {},
        presentDocumentTypes: new Set(['DOCUMENTO_PESSOAL']),
        documentTypeLabelByValue,
      }),
    ).toEqual(['Processo de precatório']);
  });

  it('should require fiscal mirror only when a certificate is positive', () => {
    const ruleItems = ['documento:ESPELHO_FISCAL_SE_CERTIDAO_POSITIVA'];

    expect(
      getPrecaturMissingDocuments({
        ruleItems,
        record: { situacaoCertidaoUniao: 'NEGATIVA' },
        presentDocumentTypes: new Set(),
        documentTypeLabelByValue,
      }),
    ).toEqual([]);

    expect(
      getPrecaturMissingDocuments({
        ruleItems,
        record: { situacaoCertidaoUniao: 'POSITIVA' },
        presentDocumentTypes: new Set(),
        documentTypeLabelByValue,
      }),
    ).toEqual(['Espelho fiscal (há certidão positiva)']);

    expect(
      getPrecaturMissingDocuments({
        ruleItems,
        record: { situacaoCertidaoUniao: 'POSITIVA' },
        presentDocumentTypes: new Set(['ESPELHO_FISCAL']),
        documentTypeLabelByValue,
      }),
    ).toEqual([]);
  });

  it('should require the marriage certificate only for married sellers', () => {
    const ruleItems = ['documento:CERTIDAO_CIVIL_SE_CASADO'];
    const labels = new Map([['CERTIDAO_CIVIL', 'Certidão de casamento']]);
    const missingFor = (
      record: Record<string, unknown>,
      present: string[] = [],
    ) =>
      getPrecaturMissingDocuments({
        ruleItems,
        record,
        presentDocumentTypes: new Set(present),
        documentTypeLabelByValue: labels,
      });

    expect(missingFor({ estadoCivil: 'SOLTEIRO' })).toEqual([]);
    expect(missingFor({})).toEqual([]);
    expect(missingFor({ estadoCivil: 'CASADO' })).toEqual([
      'Certidão de casamento (cedente casado ou em união estável)',
    ]);
    expect(missingFor({ estadoCivil: 'UNIAO_ESTAVEL' })).toHaveLength(1);
    expect(missingFor({ estadoCivil: 'CASADO' }, ['CERTIDAO_CIVIL'])).toEqual(
      [],
    );
  });

  it('should waive the precatório process only when the case has no precatório number', () => {
    const ruleItems = ['documento:PROCESSO_PRECATORIO_SE_TEM_NUMERO'];
    const run = (record: Record<string, unknown>, present: string[] = []) =>
      getPrecaturMissingDocuments({
        ruleItems,
        record,
        presentDocumentTypes: new Set(present),
        documentTypeLabelByValue,
      });

    expect(run({ __temNumeroPrecatorio: false })).toEqual([]);
    expect(run({ __temNumeroPrecatorio: true })).toEqual([
      'Processo de precatório',
    ]);
    // Sem a informação calculada, cobra (lado seguro)
    expect(run({})).toEqual(['Processo de precatório']);
    expect(
      run({ __temNumeroPrecatorio: true }, ['PROCESSO_PRECATORIO']),
    ).toEqual([]);
  });

  it('should require a "_SE_AO_CEDENTE" document only on the payment to the assignor', () => {
    const ruleItems = [
      'documento:COMPROVANTE_PAGAMENTO_SE_AO_CEDENTE',
      'documento:TRASLADO_SE_AO_CEDENTE',
    ];
    const labels = new Map([
      ['COMPROVANTE_PAGAMENTO', 'Comprovante de pagamento'],
      ['TRASLADO', 'Traslado'],
    ]);

    expect(
      getPrecaturMissingDocuments({
        ruleItems,
        record: { tipo: 'RECEBIMENTO_DO_ENTE' },
        presentDocumentTypes: new Set(),
        documentTypeLabelByValue: labels,
      }),
    ).toEqual([]);

    expect(
      getPrecaturMissingDocuments({
        ruleItems,
        record: { tipo: 'PAGAMENTO_AO_CEDENTE' },
        presentDocumentTypes: new Set(['TRASLADO']),
        documentTypeLabelByValue: labels,
      }),
    ).toEqual(['Comprovante de pagamento']);
  });
});
