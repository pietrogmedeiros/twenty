import { type WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { PrecaturDocumentFolderService } from 'src/modules/precatur-documents/services/precatur-document-folder.service';

const FOLDER_CONTEXT = {
  documentTypeLabelByValue: new Map<string, string>(),
  hasRecordTarget: true,
};

type Attachment = Record<string, unknown>;

const setup = ({ attachments }: { attachments: Attachment[] }) => {
  const repositories = {
    attachment: { find: jest.fn().mockResolvedValue(attachments) },
    negociacao: {
      find: jest
        .fn()
        .mockResolvedValue([{ id: 'deal-id', precatorioId: 'precatorio-id' }]),
    },
  };

  const globalWorkspaceOrmManager = {
    getRepository: jest.fn(
      (_workspaceId: string, objectName: keyof typeof repositories) =>
        Promise.resolve(repositories[objectName]),
    ),
  } as unknown as GlobalWorkspaceOrmManager;

  const service = new PrecaturDocumentFolderService(
    {} as unknown as WorkspaceManyOrAllFlatEntityMapsCacheService,
    globalWorkspaceOrmManager,
  );

  jest.spyOn(service, 'getFolderContext').mockResolvedValue(FOLDER_CONTEXT);

  return service;
};

const analysis = {
  id: 'analysis-id',
  negociacaoId: 'deal-id',
  precatorioId: 'precatorio-id',
};

const run = (attachments: Attachment[]) =>
  setup({ attachments }).getDocumentTypesForAnalyses({
    workspaceId: 'workspace-id',
    analyses: [analysis],
    analysisFolderContext: FOLDER_CONTEXT,
  });

describe('PrecaturDocumentFolderService.getDocumentTypesForAnalyses', () => {
  it('should count documents in the precatório folder', async () => {
    const types = await run([
      {
        targetPrecatorioId: 'precatorio-id',
        tipoDocumento: 'DOCUMENTO_PESSOAL',
      },
    ]);

    expect(types.get('analysis-id')).toEqual(new Set(['DOCUMENTO_PESSOAL']));
  });

  it('should count documents attached directly to the linked deal', async () => {
    const types = await run([
      { targetNegociacaoId: 'deal-id', tipoDocumento: 'DOCUMENTO_PESSOAL' },
    ]);

    expect(types.get('analysis-id')).toEqual(new Set(['DOCUMENTO_PESSOAL']));
  });

  it('should count documents attached to the analysis itself', async () => {
    const types = await run([
      {
        targetAnaliseJuridicaId: 'analysis-id',
        tipoDocumento: 'PROCESSO_PRECATORIO',
      },
    ]);

    expect(types.get('analysis-id')).toEqual(new Set(['PROCESSO_PRECATORIO']));
  });

  it('should ignore other records and files without a type', async () => {
    const types = await run([
      { targetNegociacaoId: 'other-deal', tipoDocumento: 'DOCUMENTO_PESSOAL' },
      { targetPrecatorioId: 'other-folder', tipoDocumento: 'CALCULO' },
      { targetNegociacaoId: 'deal-id', tipoDocumento: null },
    ]);

    expect(types.get('analysis-id')).toEqual(new Set());
  });

  it('should query the folder, the analysis and the deal attachment columns', async () => {
    const service = setup({ attachments: [] });

    await service.getDocumentTypesForAnalyses({
      workspaceId: 'workspace-id',
      analyses: [analysis],
      analysisFolderContext: FOLDER_CONTEXT,
    });

    const repository = (await (
      service as unknown as {
        globalWorkspaceOrmManager: GlobalWorkspaceOrmManager;
      }
    ).globalWorkspaceOrmManager.getRepository(
      'workspace-id',
      'attachment',
    )) as unknown as { find: jest.Mock };
    const queriedColumns = repository.find.mock.calls.flatMap(
      ([{ where }]: [{ where: Record<string, unknown>[] }]) =>
        where.flatMap((condition) => Object.keys(condition)),
    );

    expect(queriedColumns).toEqual(
      expect.arrayContaining([
        'targetPrecatorioId',
        'targetAnaliseJuridicaId',
        'targetNegociacaoId',
      ]),
    );
  });
});

describe('PrecaturDocumentFolderService.getDocumentTypesForRecords', () => {
  it('should count the linked deal documents for an analysis (same rule as reminders and Aceite)', async () => {
    const types = await setup({
      attachments: [
        { targetNegociacaoId: 'deal-id', tipoDocumento: 'DOCUMENTO_PESSOAL' },
      ],
    }).getDocumentTypesForRecords({
      workspaceId: 'workspace-id',
      objectName: 'analiseJuridica',
      records: [analysis],
      folderContext: FOLDER_CONTEXT,
    });

    expect(types.get('analysis-id')).toEqual(new Set(['DOCUMENTO_PESSOAL']));
  });

  it('should keep folder + own attachments for other objects', async () => {
    const types = await setup({
      attachments: [
        { targetPrecatorioId: 'precatorio-id', tipoDocumento: 'CALCULO' },
        {
          targetNegociacaoId: 'other-deal',
          tipoDocumento: 'DOCUMENTO_PESSOAL',
        },
      ],
    }).getDocumentTypesForRecords({
      workspaceId: 'workspace-id',
      objectName: 'negociacao',
      records: [{ id: 'deal-id', precatorioId: 'precatorio-id' }],
      folderContext: FOLDER_CONTEXT,
    });

    expect(types.get('deal-id')).toEqual(new Set(['CALCULO']));
  });

  it('should count the linked deal documents for a payment without precatório (upload from the Arquivos tab goes to the deal)', async () => {
    const types = await setup({
      attachments: [
        {
          targetNegociacaoId: 'deal-id',
          tipoDocumento: 'COMPROVANTE_PAGAMENTO',
        },
        { targetPagamentoId: 'payment-id', tipoDocumento: 'TRASLADO' },
      ],
    }).getDocumentTypesForRecords({
      workspaceId: 'workspace-id',
      objectName: 'pagamento',
      records: [
        { id: 'payment-id', precatorioId: null, negociacaoId: 'deal-id' },
      ],
      folderContext: FOLDER_CONTEXT,
    });

    expect(types.get('payment-id')).toEqual(
      new Set(['COMPROVANTE_PAGAMENTO', 'TRASLADO']),
    );
  });
});

describe('PrecaturDocumentFolderService.withDealCivilStatus', () => {
  const setupWithDeals = (deals: Record<string, unknown>[]) => {
    const dealRepository = { find: jest.fn().mockResolvedValue(deals) };
    const service = new PrecaturDocumentFolderService(
      {} as unknown as WorkspaceManyOrAllFlatEntityMapsCacheService,
      {
        getRepository: jest.fn().mockResolvedValue(dealRepository),
      } as unknown as GlobalWorkspaceOrmManager,
    );

    return { service, dealRepository };
  };

  it('should copy the civil status of the linked deal', async () => {
    const { service } = setupWithDeals([
      { id: 'deal-id', estadoCivil: 'CASADO' },
    ]);

    const [record] = await service.withDealCivilStatus({
      workspaceId: 'workspace-id',
      records: [
        { id: 'analysis-id', negociacaoId: 'deal-id' } as Record<
          string,
          unknown
        >,
      ],
    });

    expect(record.estadoCivil).toBe('CASADO');
  });

  it('should keep a civil status the record already has and skip the query', async () => {
    const { service, dealRepository } = setupWithDeals([]);

    const [record] = await service.withDealCivilStatus({
      workspaceId: 'workspace-id',
      records: [{ id: 'deal-id', negociacaoId: null, estadoCivil: 'SOLTEIRO' }],
    });

    expect(record.estadoCivil).toBe('SOLTEIRO');
    expect(dealRepository.find).not.toHaveBeenCalled();
  });

  it('should leave the status empty when the deal has none', async () => {
    const { service } = setupWithDeals([{ id: 'deal-id' }]);

    const [record] = await service.withDealCivilStatus({
      workspaceId: 'workspace-id',
      records: [
        { id: 'analysis-id', negociacaoId: 'deal-id' } as Record<
          string,
          unknown
        >,
      ],
    });

    expect(record.estadoCivil).toBeNull();
  });
});
