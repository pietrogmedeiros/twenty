import { FieldMetadataType, RelationType } from 'twenty-shared/types';

import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { type WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { type PrecaturDocumentFolderService } from 'src/modules/precatur-documents/services/precatur-document-folder.service';
import { PrecaturStageRuleValidatorService } from 'src/modules/precatur-stage-rules/services/precatur-stage-rule-validator.service';

// Metadados mínimos: Análise (com status e o vínculo "negociacao") e Negociação
const FIELDS_BY_OBJECT: Record<string, unknown[]> = {
  analiseJuridica: [
    {
      name: 'status',
      label: 'Status',
      type: FieldMetadataType.SELECT,
      options: [
        {
          value: 'PRE_ANALISE_FINALIZADA',
          label: 'Pré-análise finalizada',
          position: 2,
        },
        { value: 'DUE', label: 'Due', position: 3 },
      ],
    },
    {
      name: 'negociacao',
      label: 'Negociação',
      type: FieldMetadataType.RELATION,
      settings: { relationType: RelationType.MANY_TO_ONE },
    },
  ],
  negociacao: [
    {
      name: 'aceite',
      label: 'Aceite (Sim ou Não)',
      type: FieldMetadataType.BOOLEAN,
    },
  ],
};

jest.mock(
  'src/engine/metadata-modules/flat-object-metadata/utils/build-object-id-by-name-maps.util',
  () => ({
    buildObjectIdByNameMaps: () => ({
      idByNameSingular: {
        regraEtapa: 'regraEtapa',
        analiseJuridica: 'analiseJuridica',
        negociacao: 'negociacao',
      },
    }),
  }),
);
jest.mock(
  'src/engine/metadata-modules/flat-entity/utils/find-flat-entity-by-id-in-flat-entity-maps.util',
  () => ({
    findFlatEntityByIdInFlatEntityMaps: ({
      flatEntityId,
    }: {
      flatEntityId: string;
    }) => ({ id: flatEntityId }),
  }),
);
jest.mock(
  'src/engine/api/graphql/workspace-schema-builder/utils/get-flat-fields-for-flat-object-metadata.util',
  () => ({
    getFlatFieldsFromFlatObjectMetadata: (object: { id: string }) =>
      FIELDS_BY_OBJECT[object.id] ?? [],
  }),
);

const AUTH = { workspace: { id: 'workspace-id' } } as WorkspaceAuthContext;

const setup = ({
  deal,
  analysis = {
    id: 'analysis-id',
    status: 'PRE_ANALISE_FINALIZADA',
    negociacaoId: 'deal-id',
  },
}: {
  deal: Record<string, unknown> | null;
  analysis?: Record<string, unknown>;
}) => {
  const repositories: Record<string, { find: jest.Mock }> = {
    regraEtapa: {
      find: jest.fn().mockResolvedValue([
        {
          objectNameSingular: 'analiseJuridica',
          stageFieldName: 'status',
          stageValue: 'DUE',
          requiredFieldNames: ['negociacao:aceite'],
        },
      ]),
    },
    analiseJuridica: { find: jest.fn().mockResolvedValue([analysis]) },
    negociacao: { find: jest.fn().mockResolvedValue(deal ? [deal] : []) },
  };

  const service = new PrecaturStageRuleValidatorService(
    {
      getOrRecomputeManyOrAllFlatEntityMaps: jest.fn().mockResolvedValue({
        flatObjectMetadataMaps: {},
        flatFieldMetadataMaps: {},
      }),
    } as unknown as WorkspaceManyOrAllFlatEntityMapsCacheService,
    {
      executeInWorkspaceContext: jest.fn((callback: () => unknown) =>
        callback(),
      ),
      getRepository: jest.fn((_workspaceId: string, objectName: string) =>
        Promise.resolve(repositories[objectName]),
      ),
    } as unknown as GlobalWorkspaceOrmManager,
    {} as PrecaturDocumentFolderService,
  );

  return { service, repositories };
};

const moveToDue = (service: PrecaturStageRuleValidatorService) =>
  service.validateStageChange({
    authContext: AUTH,
    objectName: 'analiseJuridica',
    recordIds: ['analysis-id'],
    data: { status: 'DUE' },
  });

describe('PrecaturStageRuleValidatorService — item "negociacao:<campo>"', () => {
  it('should block the Due while the deal has no acceptance', async () => {
    const { service } = setup({ deal: { id: 'deal-id', aceite: false } });

    await expect(moveToDue(service)).rejects.toThrow(
      'Missing required fields for stage DUE: Aceite (Sim ou Não) (no negócio)',
    );
  });

  it('should let the analysis into the Due once the deal has the acceptance', async () => {
    const { service, repositories } = setup({
      deal: { id: 'deal-id', aceite: true },
    });

    await expect(moveToDue(service)).resolves.toBeUndefined();
    expect(repositories.negociacao.find).toHaveBeenCalledWith({
      where: { id: expect.objectContaining({ value: ['deal-id'] }) },
    });
  });

  it('should use the deal set in the same update, not the stored one', async () => {
    const { service, repositories } = setup({
      deal: { id: 'other-deal-id', aceite: true },
    });

    await expect(
      service.validateStageChange({
        authContext: AUTH,
        objectName: 'analiseJuridica',
        recordIds: ['analysis-id'],
        data: { status: 'DUE', negociacaoId: 'other-deal-id' },
      }),
    ).resolves.toBeUndefined();
    expect(repositories.negociacao.find).toHaveBeenCalledWith({
      where: { id: expect.objectContaining({ value: ['other-deal-id'] }) },
    });
  });

  it('should count the item as missing when the analysis has no deal', async () => {
    const { service } = setup({
      deal: null,
      analysis: {
        id: 'analysis-id',
        status: 'PRE_ANALISE_FINALIZADA',
        negociacaoId: null,
      },
    });

    await expect(moveToDue(service)).rejects.toThrow('(no negócio)');
  });
});
