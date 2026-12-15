import { FieldMetadataType } from 'twenty-shared/types';

import { type WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { PrecaturSharedFieldsService } from 'src/modules/precatur-shared-fields/services/precatur-shared-fields.service';
import { type PrecaturSharedFieldSyncRequest } from 'src/modules/precatur-shared-fields/utils/get-precatur-shared-field-sync-requests.util';

type Row = Record<string, unknown> & { id: string };

type FieldSpec = {
  name: string;
  type: FieldMetadataType;
  options?: string[];
  isActive?: boolean;
};

const SPHERE_OPTIONS = ['MUNICIPAL', 'ESTADUAL', 'FEDERAL'];

const ALL_FIELDS: Record<string, FieldSpec[]> = {
  negociacao: [
    {
      name: 'tags',
      type: FieldMetadataType.MULTI_SELECT,
      options: SPHERE_OPTIONS,
    },
    { name: 'analiseHonorariosValor', type: FieldMetadataType.CURRENCY },
  ],
  analiseJuridica: [
    { name: 'negociacaoId', type: FieldMetadataType.UUID },
    {
      name: 'esfera',
      type: FieldMetadataType.MULTI_SELECT,
      options: SPHERE_OPTIONS,
    },
    { name: 'honorariosContratuaisValor', type: FieldMetadataType.CURRENCY },
  ],
};

// Mapas de metadados no formato do cache (os utils de verdade leem deles)
const buildFlatMaps = (fieldsByObject: Record<string, FieldSpec[]>) => {
  const objects = {
    byUniversalIdentifier: {},
    universalIdentifierById: {},
    universalIdentifiersByApplicationId: {},
  } as Record<string, Record<string, unknown>>;
  const fields = {
    byUniversalIdentifier: {},
    universalIdentifierById: {},
    universalIdentifiersByApplicationId: {},
  } as Record<string, Record<string, unknown>>;

  for (const [objectName, fieldSpecs] of Object.entries(fieldsByObject)) {
    const fieldIds = fieldSpecs.map((field) => {
      const id = `${objectName}.${field.name}`;

      fields.byUniversalIdentifier[`u-${id}`] = {
        id,
        name: field.name,
        type: field.type,
        isActive: field.isActive ?? true,
        options:
          field.options?.map((value, position) => ({
            value,
            label: value,
            position,
          })) ?? null,
      };
      fields.universalIdentifierById[id] = `u-${id}`;

      return id;
    });

    objects.byUniversalIdentifier[`u-${objectName}`] = {
      id: objectName,
      nameSingular: objectName,
      namePlural: `${objectName}s`,
      fieldIds,
    };
    objects.universalIdentifierById[objectName] = `u-${objectName}`;
  }

  return { flatObjectMetadataMaps: objects, flatFieldMetadataMaps: fields };
};

// Dá a vez a outras promessas (simula ida e volta ao banco)
// (microtarefas: a configuração de testes usa temporizadores falsos)
const tick = async () => {
  for (let step = 0; step < 3; step++) {
    await Promise.resolve();
  }
};

const setup = ({
  deals,
  analyses,
  fieldsByObject = ALL_FIELDS,
  failDealIds = [],
}: {
  deals: Row[];
  analyses: Row[];
  fieldsByObject?: Record<string, FieldSpec[]>;
  failDealIds?: string[];
}) => {
  const clone = <T>(value: T): T => JSON.parse(JSON.stringify(value));

  const dealRepository = {
    findOne: jest.fn(async ({ where }: { where: { id: string } }) => {
      await tick();

      if (failDealIds.includes(where.id)) {
        throw new Error('boom');
      }

      const deal = deals.find((row) => row.id === where.id);

      return deal ? clone(deal) : null;
    }),
    update: jest.fn(async ({ id }: { id: string }, data: Row) => {
      await tick();
      Object.assign(deals.find((row) => row.id === id) ?? {}, data);
    }),
  };

  // Respeita where/order/take como o banco: o serviço escolhe a mais recente
  const analysisRepository = {
    find: jest.fn(
      async ({
        where,
        order,
        take,
      }: {
        where: { negociacaoId: string };
        order: Record<string, 'ASC' | 'DESC'>;
        take?: number;
      }) => {
        await tick();

        const rows = analyses
          .filter((row) => row.negociacaoId === where.negociacaoId)
          .sort((rowA, rowB) => {
            for (const [key, direction] of Object.entries(order)) {
              const valueA = String(rowA[key]);
              const valueB = String(rowB[key]);

              if (valueA !== valueB) {
                return (
                  (valueA < valueB ? -1 : 1) * (direction === 'DESC' ? -1 : 1)
                );
              }
            }

            return 0;
          });

        return clone(rows.slice(0, take ?? rows.length));
      },
    ),
    update: jest.fn(async ({ id }: { id: string }, data: Row) => {
      await tick();
      Object.assign(analyses.find((row) => row.id === id) ?? {}, data);
    }),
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
    getRepository: jest.fn(
      async (_workspaceId: string, objectName: string) =>
        repositories[objectName],
    ),
  };
  const cacheService = {
    getOrRecomputeManyOrAllFlatEntityMaps: jest
      .fn()
      .mockResolvedValue(buildFlatMaps(fieldsByObject)),
  };

  const service = new PrecaturSharedFieldsService(
    ormManager as unknown as GlobalWorkspaceOrmManager,
    cacheService as unknown as WorkspaceManyOrAllFlatEntityMapsCacheService,
  );

  return { service, dealRepository, analysisRepository, ormManager };
};

const analysisChange = (
  dealId: string,
  analysisId: string,
  values: Record<string, unknown>,
  actorMemberId?: string,
): PrecaturSharedFieldSyncRequest => ({
  dealId,
  mode: 'analysisToDeal',
  actorMemberId,
  analysisId,
  changedFieldNames: new Set(Object.keys(values)),
  sourceValues: values,
});

const dealChange = (
  dealId: string,
  values: Record<string, unknown>,
): PrecaturSharedFieldSyncRequest => ({
  dealId,
  mode: 'dealToAnalysis',
  actorMemberId: undefined,
  changedFieldNames: new Set(Object.keys(values)),
  sourceValues: values,
});

describe('PrecaturSharedFieldsService', () => {
  it('should read the select options from the metadata', async () => {
    const { service } = setup({ deals: [], analyses: [] });

    const { pairs, allowedValues } = await service.getSetup('ws');

    expect(pairs.map(({ dealField }) => dealField)).toEqual([
      'tags',
      'analiseHonorariosValor',
    ]);
    expect(allowedValues.analysis.get('esfera')).toEqual(
      new Set(SPHERE_OPTIONS),
    );
    expect(allowedValues.deal.has('analiseHonorariosValor')).toBe(false);
  });

  it('should copy the sphere filled by the lawyer to the deal, in her name', async () => {
    const deals = [{ id: 'deal-1', tags: null }];
    const { service, dealRepository } = setup({
      deals,
      analyses: [
        {
          id: 'an-1',
          negociacaoId: 'deal-1',
          createdAt: '2026-12-01',
          esfera: ['FEDERAL'],
        },
      ],
    });

    await service.sync('ws', [
      analysisChange('deal-1', 'an-1', { esfera: ['FEDERAL'] }, 'lawyer'),
    ]);

    expect(deals[0].tags).toEqual(['FEDERAL']);
    expect(dealRepository.update).toHaveBeenCalledWith(
      { id: 'deal-1' },
      expect.objectContaining({
        updatedBy: expect.objectContaining({
          workspaceMemberId: 'lawyer',
          name: 'Ana Lima',
        }),
      }),
    );
  });

  it('should copy the fees typed by the closer to the LATEST analysis only', async () => {
    const analyses = [
      {
        id: 'an-old',
        negociacaoId: 'deal-1',
        createdAt: '2026-11-01',
        honorariosContratuaisValor: { amountMicros: null },
      },
      {
        id: 'an-new',
        negociacaoId: 'deal-1',
        createdAt: '2026-12-01',
        honorariosContratuaisValor: { amountMicros: null },
      },
      {
        id: 'an-other',
        negociacaoId: 'deal-2',
        createdAt: '2026-12-10',
        honorariosContratuaisValor: { amountMicros: null },
      },
    ];
    const fees = { amountMicros: 3_000_000, currencyCode: 'BRL' };
    const { service } = setup({
      deals: [{ id: 'deal-1', analiseHonorariosValor: fees }],
      analyses,
    });

    await service.sync('ws', [
      dealChange('deal-1', { analiseHonorariosValor: fees }),
    ]);

    expect(
      analyses.find((row) => row.id === 'an-new')?.honorariosContratuaisValor,
    ).toEqual(fees);
    expect(
      analyses.find((row) => row.id === 'an-old')?.honorariosContratuaisValor,
    ).toEqual({ amountMicros: null });
    expect(
      analyses.find((row) => row.id === 'an-other')?.honorariosContratuaisValor,
    ).toEqual({ amountMicros: null });
  });

  it('should break a creation tie by id', async () => {
    const analyses = [
      {
        id: 'an-a',
        negociacaoId: 'deal-1',
        createdAt: '2026-12-01',
        esfera: null,
      },
      {
        id: 'an-b',
        negociacaoId: 'deal-1',
        createdAt: '2026-12-01',
        esfera: null,
      },
    ];
    const { service } = setup({
      deals: [{ id: 'deal-1', tags: ['ESTADUAL'] }],
      analyses,
    });

    await service.sync('ws', [dealChange('deal-1', { tags: ['ESTADUAL'] })]);

    expect(analyses.map((row) => row.esfera)).toEqual([null, ['ESTADUAL']]);
  });

  it('should not let an older analysis overwrite the deal', async () => {
    const deals = [{ id: 'deal-1', tags: ['ESTADUAL'] }];
    const { service, dealRepository } = setup({
      deals,
      analyses: [
        {
          id: 'an-old',
          negociacaoId: 'deal-1',
          createdAt: '2026-11-01',
          esfera: ['FEDERAL'],
        },
        {
          id: 'an-new',
          negociacaoId: 'deal-1',
          createdAt: '2026-12-01',
          esfera: ['ESTADUAL'],
        },
      ],
    });

    await service.sync('ws', [
      analysisChange('deal-1', 'an-old', { esfera: ['FEDERAL'] }),
    ]);

    expect(dealRepository.update).not.toHaveBeenCalled();
  });

  it('should do nothing for a deal without analysis', async () => {
    const { service, dealRepository, analysisRepository } = setup({
      deals: [{ id: 'deal-1', tags: ['ESTADUAL'] }],
      analyses: [],
    });

    await service.sync('ws', [dealChange('deal-1', { tags: ['ESTADUAL'] })]);

    expect(dealRepository.update).not.toHaveBeenCalled();
    expect(analysisRepository.update).not.toHaveBeenCalled();
  });

  it('should skip a superseded event (the source already has another value)', async () => {
    const analyses = [
      {
        id: 'an-1',
        negociacaoId: 'deal-1',
        createdAt: '2026-12-01',
        esfera: ['MUNICIPAL'],
      },
    ];
    const { service, analysisRepository } = setup({
      // O negócio já foi mudado de novo depois do evento
      deals: [{ id: 'deal-1', tags: ['FEDERAL'] }],
      analyses,
    });

    await service.sync('ws', [dealChange('deal-1', { tags: ['ESTADUAL'] })]);

    expect(analysisRepository.update).not.toHaveBeenCalled();
  });

  it('should converge without swapping when both sides change at the same time', async () => {
    // O closer pôs ESTADUAL no negócio e a advogada pôs FEDERAL na análise
    // quase juntos: os dois eventos chegam em paralelo
    const deals = [{ id: 'deal-1', tags: ['ESTADUAL'] }];
    const analyses = [
      {
        id: 'an-1',
        negociacaoId: 'deal-1',
        createdAt: '2026-12-01',
        esfera: ['FEDERAL'],
      },
    ];
    const { service, dealRepository, analysisRepository } = setup({
      deals,
      analyses,
    });

    await Promise.all([
      service.sync('ws', [dealChange('deal-1', { tags: ['ESTADUAL'] })]),
      service.sync('ws', [
        analysisChange('deal-1', 'an-1', { esfera: ['FEDERAL'] }),
      ]),
    ]);

    // Sem trocar: os dois lados ficam com o mesmo valor (um dos dois)
    expect(deals[0].tags).toEqual(analyses[0].esfera);
    expect([['ESTADUAL'], ['FEDERAL']]).toContainEqual(deals[0].tags);

    // A cópia gravada gera um evento do lado copiado: ele não muda mais nada
    const writes =
      dealRepository.update.mock.calls.length +
      analysisRepository.update.mock.calls.length;

    expect(writes).toBe(1);

    await Promise.all([
      service.sync('ws', [dealChange('deal-1', { tags: deals[0].tags })]),
      service.sync('ws', [
        analysisChange('deal-1', 'an-1', { esfera: analyses[0].esfera }),
      ]),
    ]);

    expect(
      dealRepository.update.mock.calls.length +
        analysisRepository.update.mock.calls.length,
    ).toBe(writes);
  });

  it('should keep syncing the batch when one deal fails', async () => {
    const analyses = [
      {
        id: 'an-2',
        negociacaoId: 'deal-2',
        createdAt: '2026-12-01',
        esfera: null,
      },
    ];
    const { service } = setup({
      deals: [{ id: 'deal-2', tags: ['MUNICIPAL'] }],
      analyses,
      failDealIds: ['deal-1'],
    });

    await service.sync('ws', [
      dealChange('deal-1', { tags: ['MUNICIPAL'] }),
      dealChange('deal-2', { tags: ['MUNICIPAL'] }),
    ]);

    expect(analyses[0].esfera).toEqual(['MUNICIPAL']);
  });

  it('should do nothing in a workspace without the fields', async () => {
    const { service, ormManager } = setup({
      deals: [],
      analyses: [],
      fieldsByObject: {
        negociacao: ALL_FIELDS.negociacao,
        analiseJuridica: [
          { name: 'negociacaoId', type: FieldMetadataType.UUID },
          // Campo desativado conta como ausente
          {
            name: 'honorariosContratuaisValor',
            type: FieldMetadataType.CURRENCY,
            isActive: false,
          },
        ],
      },
    });

    await service.sync('ws', [
      { dealId: 'deal-1', mode: 'preferDeal', actorMemberId: undefined },
    ]);

    expect(ormManager.getRepository).not.toHaveBeenCalled();
  });

  it('should sync only the pairs that exist in the workspace', async () => {
    const analyses = [
      {
        id: 'an-1',
        negociacaoId: 'deal-1',
        createdAt: '2026-12-01',
        esfera: null,
        honorariosContratuaisValor: { amountMicros: null },
      },
    ];
    const { service } = setup({
      deals: [
        {
          id: 'deal-1',
          tags: ['FEDERAL'],
          analiseHonorariosValor: { amountMicros: 5 },
        },
      ],
      analyses,
      fieldsByObject: {
        negociacao: [ALL_FIELDS.negociacao[0]],
        analiseJuridica: ALL_FIELDS.analiseJuridica,
      },
    });

    await service.sync('ws', [
      { dealId: 'deal-1', mode: 'preferDeal', actorMemberId: undefined },
    ]);

    expect(analyses[0].esfera).toEqual(['FEDERAL']);
    expect(analyses[0].honorariosContratuaisValor).toEqual({
      amountMicros: null,
    });
  });
});
