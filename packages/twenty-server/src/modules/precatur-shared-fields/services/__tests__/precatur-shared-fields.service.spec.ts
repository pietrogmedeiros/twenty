import { type WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { PRECATUR_SHARED_FIELD_PAIRS } from 'src/modules/precatur-shared-fields/constants/precatur-shared-fields.constants';
import { PrecaturSharedFieldsService } from 'src/modules/precatur-shared-fields/services/precatur-shared-fields.service';

const SPHERES = new Set(['MUNICIPAL', 'ESTADUAL', 'FEDERAL']);

const setup = ({
  deals,
  analyses,
  failDealIds = [],
}: {
  deals: Record<string, unknown>[];
  analyses: Record<string, unknown>[];
  failDealIds?: string[];
}) => {
  const dealRepository = {
    findOne: jest.fn(({ where }: { where: { id: string } }) => {
      if (failDealIds.includes(where.id)) {
        throw new Error('boom');
      }

      return Promise.resolve(deals.find((deal) => deal.id === where.id));
    }),
    update: jest.fn().mockResolvedValue(undefined),
  };
  const analysisRepository = {
    // Já em ordem: a primeira de cada negócio é a mais recente
    find: jest.fn(({ where }: { where: { negociacaoId: string } }) =>
      Promise.resolve(
        analyses
          .filter((analysis) => analysis.negociacaoId === where.negociacaoId)
          .slice(0, 1),
      ),
    ),
    update: jest.fn().mockResolvedValue(undefined),
  };
  const memberRepository = {
    findOne: jest.fn().mockResolvedValue({
      id: 'lawyer',
      name: { firstName: 'Ana', lastName: 'Lima' },
    }),
  };
  const repositories: Record<string, unknown> = {
    negociacao: dealRepository,
    analiseJuridica: analysisRepository,
    workspaceMember: memberRepository,
  };

  const ormManager = {
    executeInWorkspaceContext: jest.fn((callback: () => unknown) => callback()),
    getRepository: jest.fn((_workspaceId: string, objectName: string) =>
      Promise.resolve(repositories[objectName]),
    ),
  };

  const service = new PrecaturSharedFieldsService(
    ormManager as unknown as GlobalWorkspaceOrmManager,
    {} as WorkspaceManyOrAllFlatEntityMapsCacheService,
  );

  jest.spyOn(service, 'getSetup').mockResolvedValue({
    pairs: [...PRECATUR_SHARED_FIELD_PAIRS],
    allowedValues: {
      deal: new Map([['tags', SPHERES]]),
      analysis: new Map([['esfera', SPHERES]]),
    },
  });

  return { service, dealRepository, analysisRepository, ormManager };
};

describe('PrecaturSharedFieldsService', () => {
  it('should copy the sphere filled by the lawyer to the deal, in her name', async () => {
    const { service, dealRepository, analysisRepository } = setup({
      deals: [{ id: 'deal-1', tags: null }],
      analyses: [{ id: 'an-1', negociacaoId: 'deal-1', esfera: ['FEDERAL'] }],
    });

    await service.sync('ws', [
      {
        dealId: 'deal-1',
        mode: 'analysisToDeal',
        actorMemberId: 'lawyer',
        analysisId: 'an-1',
        changedFieldNames: new Set(['esfera']),
      },
    ]);

    expect(dealRepository.update).toHaveBeenCalledWith(
      { id: 'deal-1' },
      expect.objectContaining({
        tags: ['FEDERAL'],
        updatedBy: expect.objectContaining({
          workspaceMemberId: 'lawyer',
          name: 'Ana Lima',
        }),
      }),
    );
    expect(analysisRepository.update).not.toHaveBeenCalled();
  });

  it('should copy the fees typed by the closer to the latest analysis', async () => {
    const { service, analysisRepository, dealRepository } = setup({
      deals: [
        {
          id: 'deal-1',
          analiseHonorariosValor: {
            amountMicros: 3_000_000,
            currencyCode: 'BRL',
          },
        },
      ],
      analyses: [
        {
          id: 'an-2',
          negociacaoId: 'deal-1',
          honorariosContratuaisValor: { amountMicros: null },
        },
      ],
    });

    await service.sync('ws', [
      {
        dealId: 'deal-1',
        mode: 'dealToAnalysis',
        actorMemberId: undefined,
        changedFieldNames: new Set(['analiseHonorariosValor']),
      },
    ]);

    expect(analysisRepository.update).toHaveBeenCalledWith(
      { id: 'an-2' },
      expect.objectContaining({
        honorariosContratuaisValor: {
          amountMicros: 3_000_000,
          currencyCode: 'BRL',
        },
        updatedBy: expect.objectContaining({ name: 'Sistema' }),
      }),
    );
    expect(dealRepository.update).not.toHaveBeenCalled();
  });

  it('should not let an older analysis overwrite the deal', async () => {
    const { service, dealRepository, analysisRepository } = setup({
      deals: [{ id: 'deal-1', tags: ['ESTADUAL'] }],
      analyses: [
        { id: 'an-new', negociacaoId: 'deal-1', esfera: ['ESTADUAL'] },
      ],
    });

    await service.sync('ws', [
      {
        dealId: 'deal-1',
        mode: 'analysisToDeal',
        actorMemberId: 'lawyer',
        analysisId: 'an-old',
        changedFieldNames: new Set(['esfera']),
      },
    ]);

    expect(dealRepository.update).not.toHaveBeenCalled();
    expect(analysisRepository.update).not.toHaveBeenCalled();
  });

  it('should do nothing for a deal without analysis', async () => {
    const { service, dealRepository, analysisRepository } = setup({
      deals: [{ id: 'deal-1', tags: ['ESTADUAL'] }],
      analyses: [],
    });

    await service.sync('ws', [
      {
        dealId: 'deal-1',
        mode: 'dealToAnalysis',
        actorMemberId: 'closer',
        changedFieldNames: new Set(['tags']),
      },
    ]);

    expect(dealRepository.update).not.toHaveBeenCalled();
    expect(analysisRepository.update).not.toHaveBeenCalled();
  });

  it('should keep syncing the batch when one deal fails', async () => {
    const { service, analysisRepository } = setup({
      deals: [{ id: 'deal-2', tags: ['MUNICIPAL'] }],
      analyses: [{ id: 'an-2', negociacaoId: 'deal-2', esfera: null }],
      failDealIds: ['deal-1'],
    });

    await service.sync('ws', [
      {
        dealId: 'deal-1',
        mode: 'dealToAnalysis',
        actorMemberId: undefined,
        changedFieldNames: new Set(['tags']),
      },
      {
        dealId: 'deal-2',
        mode: 'dealToAnalysis',
        actorMemberId: undefined,
        changedFieldNames: new Set(['tags']),
      },
    ]);

    expect(analysisRepository.update).toHaveBeenCalledWith(
      { id: 'an-2' },
      expect.objectContaining({ esfera: ['MUNICIPAL'] }),
    );
  });

  it('should do nothing in a workspace without the fields', async () => {
    const { service, ormManager } = setup({ deals: [], analyses: [] });

    jest.spyOn(service, 'getSetup').mockResolvedValue({
      pairs: [],
      allowedValues: { deal: new Map(), analysis: new Map() },
    });

    await service.sync('ws', [
      { dealId: 'deal-1', mode: 'preferDeal', actorMemberId: undefined },
    ]);

    expect(ormManager.getRepository).not.toHaveBeenCalled();
  });
});
