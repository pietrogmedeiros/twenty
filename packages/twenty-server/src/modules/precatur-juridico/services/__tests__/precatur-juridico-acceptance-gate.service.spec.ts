import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { type PrecaturDocumentFolderService } from 'src/modules/precatur-documents/services/precatur-document-folder.service';
import { PrecaturJuridicoAcceptanceGateService } from 'src/modules/precatur-juridico/services/precatur-juridico-acceptance-gate.service';

const authContext = {
  workspace: { id: 'workspace-id' },
} as unknown as WorkspaceAuthContext;

const FOLDER_CONTEXT = {
  hasRecordTarget: true,
  documentTypeLabelByValue: new Map([
    ['DOCUMENTO_PESSOAL', 'Documento pessoal'],
    ['PROCESSO_PRECATORIO', 'Processo do precatório'],
  ]),
};

const setup = ({
  deal = { id: 'deal-id', aceite: false },
  analysis = {
    id: 'analysis-id',
    negociacaoId: 'deal-id',
    status: 'PRE_ANALISE_FINALIZADA',
  } as {
    id: string;
    negociacaoId: string;
    status: string | null;
  } | null,
  civilStatus = undefined as string | null | undefined,
  presentTypes = [] as string[],
  ruleItems = ['documento:DOCUMENTO_PESSOAL'],
  folderContext = FOLDER_CONTEXT as typeof FOLDER_CONTEXT | null,
} = {}) => {
  const repositories = {
    negociacao: { find: jest.fn().mockResolvedValue([deal]) },
    analiseJuridica: {
      find: jest.fn().mockResolvedValue(analysis === null ? [] : [analysis]),
    },
  };

  const globalWorkspaceOrmManager = {
    executeInWorkspaceContext: jest.fn((callback: () => unknown) => callback()),
    getRepository: jest.fn(
      (_workspaceId: string, objectName: keyof typeof repositories) =>
        Promise.resolve(repositories[objectName]),
    ),
  } as unknown as GlobalWorkspaceOrmManager;

  const folderService = {
    getFolderContext: jest.fn().mockResolvedValue(folderContext),
    getRequiredDocumentRuleItems: jest.fn().mockResolvedValue(ruleItems),
    getDocumentTypesForAnalyses: jest
      .fn()
      .mockResolvedValue(new Map([['analysis-id', new Set(presentTypes)]])),
    withDealCivilStatus: jest.fn(
      ({ records }: { records: Record<string, unknown>[] }) =>
        Promise.resolve(
          records.map((record) => ({ ...record, estadoCivil: civilStatus })),
        ),
    ),
  };

  return {
    service: new PrecaturJuridicoAcceptanceGateService(
      globalWorkspaceOrmManager,
      folderService as unknown as PrecaturDocumentFolderService,
    ),
    folderService,
  };
};

const markAcceptance = {
  authContext,
  recordIds: ['deal-id'],
  data: { aceite: true },
};

describe('PrecaturJuridicoAcceptanceGateService', () => {
  it('should block the acceptance while the personal document is missing', async () => {
    const { service } = setup();

    await expect(service.validateAcceptance(markAcceptance)).rejects.toThrow(
      'cannot be accepted: missing Documento pessoal',
    );
  });

  it('should let the acceptance through once the document is in the folder', async () => {
    const { service } = setup({ presentTypes: ['DOCUMENTO_PESSOAL'] });

    await expect(
      service.validateAcceptance(markAcceptance),
    ).resolves.toBeUndefined();
  });

  it('should fall back to the personal document when the Due rule has none', async () => {
    const { service } = setup({ ruleItems: [] });

    await expect(service.validateAcceptance(markAcceptance)).rejects.toThrow(
      'missing Documento pessoal',
    );
  });

  it('should follow the Due rule when it asks for more documents', async () => {
    const { service } = setup({
      ruleItems: [
        'documento:DOCUMENTO_PESSOAL',
        'documento:PROCESSO_PRECATORIO',
      ],
      presentTypes: ['DOCUMENTO_PESSOAL'],
    });

    await expect(service.validateAcceptance(markAcceptance)).rejects.toThrow(
      'missing Processo do precatório',
    );
  });

  it('should block the acceptance while the pre-analysis is not finished', async () => {
    for (const status of [
      'PRE_ANALISE_AUTOMATICA',
      'DIREITO_CREDITORIO',
      null,
    ]) {
      const { service, folderService } = setup({
        analysis: { id: 'analysis-id', negociacaoId: 'deal-id', status },
        presentTypes: ['DOCUMENTO_PESSOAL'],
      });

      await expect(service.validateAcceptance(markAcceptance)).rejects.toThrow(
        'pre-analysis not finished',
      );
      expect(folderService.getDocumentTypesForAnalyses).not.toHaveBeenCalled();
    }
  });

  it('should block the acceptance of a rejected analysis', async () => {
    const { service } = setup({
      analysis: {
        id: 'analysis-id',
        negociacaoId: 'deal-id',
        status: 'REPROVADO',
      },
      presentTypes: ['DOCUMENTO_PESSOAL'],
    });

    await expect(service.validateAcceptance(markAcceptance)).rejects.toThrow(
      'analysis rejected',
    );
  });

  it('should let a re-acceptance through once the Due already started', async () => {
    for (const status of ['DUE', 'ANALISE_DEFINITIVA', 'APROVADO']) {
      const { service } = setup({
        analysis: { id: 'analysis-id', negociacaoId: 'deal-id', status },
        presentTypes: ['DOCUMENTO_PESSOAL'],
      });

      await expect(
        service.validateAcceptance(markAcceptance),
      ).resolves.toBeUndefined();
    }
  });

  it('should ask for the marriage certificate when the seller is married', async () => {
    const { service } = setup({
      ruleItems: [
        'documento:DOCUMENTO_PESSOAL',
        'documento:CERTIDAO_CIVIL_SE_CASADO',
      ],
      presentTypes: ['DOCUMENTO_PESSOAL'],
      civilStatus: 'CASADO',
    });

    await expect(service.validateAcceptance(markAcceptance)).rejects.toThrow(
      'cannot be accepted: missing',
    );
  });

  it('should not ask for the marriage certificate when the seller is single', async () => {
    const { service } = setup({
      ruleItems: [
        'documento:DOCUMENTO_PESSOAL',
        'documento:CERTIDAO_CIVIL_SE_CASADO',
      ],
      presentTypes: ['DOCUMENTO_PESSOAL'],
      civilStatus: 'SOLTEIRO',
    });

    await expect(
      service.validateAcceptance(markAcceptance),
    ).resolves.toBeUndefined();
  });

  it('should ignore updates that do not mark the acceptance', async () => {
    const { service, folderService } = setup();

    await expect(
      service.validateAcceptance({
        ...markAcceptance,
        data: { aceite: false },
      }),
    ).resolves.toBeUndefined();
    await expect(
      service.validateAcceptance({
        ...markAcceptance,
        data: { status: 'EM_NEGOCIACAO' },
      }),
    ).resolves.toBeUndefined();
    expect(folderService.getFolderContext).not.toHaveBeenCalled();
  });

  it('should not re-check a deal that was already accepted', async () => {
    const { service } = setup({ deal: { id: 'deal-id', aceite: true } });

    await expect(
      service.validateAcceptance(markAcceptance),
    ).resolves.toBeUndefined();
  });

  it('should let it through when the deal has no analysis to open the Due on', async () => {
    const { service } = setup({ analysis: null });

    await expect(
      service.validateAcceptance(markAcceptance),
    ).resolves.toBeUndefined();
  });

  it('should still check the analysis status in a workspace without the documents folder', async () => {
    const { service } = setup({
      folderContext: null,
      analysis: {
        id: 'analysis-id',
        negociacaoId: 'deal-id',
        status: 'PRE_ANALISE_AUTOMATICA',
      },
    });

    await expect(service.validateAcceptance(markAcceptance)).rejects.toThrow(
      'pre-analysis not finished',
    );
  });

  it('should use the civil status sent together with the acceptance', async () => {
    const { service, folderService } = setup({
      ruleItems: [
        'documento:DOCUMENTO_PESSOAL',
        'documento:CERTIDAO_CIVIL_SE_CASADO',
      ],
      presentTypes: ['DOCUMENTO_PESSOAL'],
    });

    (folderService.withDealCivilStatus as jest.Mock).mockImplementation(
      ({ records }: { records: Record<string, unknown>[] }) =>
        Promise.resolve(records),
    );

    await expect(
      service.validateAcceptance({
        ...markAcceptance,
        data: { aceite: true, estadoCivil: 'CASADO' },
      }),
    ).rejects.toThrow('cannot be accepted: missing');
  });

  it('should skip the check in a workspace without the documents folder', async () => {
    const { service } = setup({ folderContext: null });

    await expect(
      service.validateAcceptance(markAcceptance),
    ).resolves.toBeUndefined();
  });

  it('should refuse a bulk update without explicit ids', async () => {
    const { service } = setup();

    await expect(
      service.validateAcceptance({ ...markAcceptance, recordIds: null }),
    ).rejects.toThrow('requires explicit record ids');
  });
});
