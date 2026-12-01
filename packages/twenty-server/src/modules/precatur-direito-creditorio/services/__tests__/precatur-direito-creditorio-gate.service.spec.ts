import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { PrecaturDireitoCreditorioGateService } from 'src/modules/precatur-direito-creditorio/services/precatur-direito-creditorio-gate.service';

const authContext = {
  workspace: { id: 'workspace-id' },
} as unknown as WorkspaceAuthContext;

type Analysis = {
  id: string;
  status: string;
  precatorioId: string | null;
  negociacaoId: string | null;
};

const setup = ({
  analysis = {
    id: 'analysis-id',
    status: 'PRE_ANALISE_AUTOMATICA',
    precatorioId: 'precatorio-id',
    negociacaoId: 'deal-id',
  },
  precatorioNumber = null,
  dealNumber = null,
}: {
  analysis?: Analysis;
  precatorioNumber?: string | null;
  dealNumber?: string | null;
} = {}) => {
  const repositories = {
    analiseJuridica: { find: jest.fn().mockResolvedValue([analysis]) },
    precatorio: {
      findOne: jest.fn().mockResolvedValue({
        id: 'precatorio-id',
        numeroPrecatorio: precatorioNumber,
      }),
    },
    negociacao: {
      findOne: jest
        .fn()
        .mockResolvedValue({ id: 'deal-id', numeroPrecatorio: dealNumber }),
    },
  };

  const globalWorkspaceOrmManager = {
    executeInWorkspaceContext: jest.fn((callback: () => unknown) => callback()),
    getRepository: jest.fn(
      (_workspaceId: string, objectName: keyof typeof repositories) =>
        Promise.resolve(repositories[objectName]),
    ),
  } as unknown as GlobalWorkspaceOrmManager;

  return {
    service: new PrecaturDireitoCreditorioGateService(
      globalWorkspaceOrmManager,
    ),
    repositories,
  };
};

const enterDireitoCreditorio = {
  authContext,
  recordIds: ['analysis-id'],
  data: { status: 'DIREITO_CREDITORIO' },
};

describe('PrecaturDireitoCreditorioGateService', () => {
  it('should block entering Direito creditório when the precatório already has a number', async () => {
    const { service } = setup({
      precatorioNumber: '1234567-89.2026.8.08.0000',
    });

    await expect(service.validateEntry(enterDireitoCreditorio)).rejects.toThrow(
      'already has a precatório number',
    );
  });

  it('should block entering Direito creditório when the deal already has a number', async () => {
    const { service } = setup({ dealNumber: '1234567-89.2026.8.08.0000' });

    await expect(service.validateEntry(enterDireitoCreditorio)).rejects.toThrow(
      'already has a precatório number',
    );
  });

  it('should let the analysis in when no number is filled anywhere', async () => {
    for (const emptyValue of [null, '', '   ']) {
      const { service } = setup({
        precatorioNumber: emptyValue,
        dealNumber: emptyValue,
      });

      await expect(
        service.validateEntry(enterDireitoCreditorio),
      ).resolves.toBeUndefined();
    }
  });

  it('should let the analysis in when there is nothing linked to check', async () => {
    const { service, repositories } = setup({
      analysis: {
        id: 'analysis-id',
        status: 'PRE_ANALISE_AUTOMATICA',
        precatorioId: null,
        negociacaoId: null,
      },
    });

    await expect(
      service.validateEntry(enterDireitoCreditorio),
    ).resolves.toBeUndefined();
    expect(repositories.precatorio.findOne).not.toHaveBeenCalled();
    expect(repositories.negociacao.findOne).not.toHaveBeenCalled();
  });

  it('should ignore analyses already in Direito creditório', async () => {
    const { service } = setup({
      analysis: {
        id: 'analysis-id',
        status: 'DIREITO_CREDITORIO',
        precatorioId: 'precatorio-id',
        negociacaoId: 'deal-id',
      },
      precatorioNumber: '1234567-89.2026.8.08.0000',
    });

    await expect(
      service.validateEntry(enterDireitoCreditorio),
    ).resolves.toBeUndefined();
  });

  it('should not look at moves to other stages', async () => {
    const { service, repositories } = setup({
      precatorioNumber: '1234567-89.2026.8.08.0000',
    });

    await service.validateEntry({
      ...enterDireitoCreditorio,
      data: { status: 'DUE' },
    });

    expect(repositories.analiseJuridica.find).not.toHaveBeenCalled();
  });
});
