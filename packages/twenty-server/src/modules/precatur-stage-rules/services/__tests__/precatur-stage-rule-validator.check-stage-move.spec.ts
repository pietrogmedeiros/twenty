import { FieldMetadataType, RelationType } from 'twenty-shared/types';

import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { type WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { type PrecaturDocumentFolderService } from 'src/modules/precatur-documents/services/precatur-document-folder.service';
import { PrecaturStageRuleValidatorService } from 'src/modules/precatur-stage-rules/services/precatur-stage-rule-validator.service';

// Metadados mínimos: Negociação (funil com 4 etapas) e Análise (Due exige o
// aceite do negócio e um documento)
const FIELDS_BY_OBJECT: Record<string, unknown[]> = {
  negociacao: [
    {
      name: 'status',
      label: 'Status',
      type: FieldMetadataType.SELECT,
      options: [
        { value: 'EM_NEGOCIACAO', label: 'Em negociação', position: 0 },
        { value: 'PROPOSTA', label: 'Proposta', position: 1 },
        { value: 'FECHADO', label: 'Fechado', position: 2 },
        { value: 'PERDIDO', label: 'Perdido', position: 3 },
      ],
    },
    {
      name: 'propostaInicial',
      label: 'Proposta Inicial ($)',
      type: FieldMetadataType.CURRENCY,
    },
    {
      name: 'valorCedente',
      label: 'Valor Cedente',
      type: FieldMetadataType.CURRENCY,
    },
    {
      name: 'dadosBancarios',
      label: 'Dados Bancários',
      type: FieldMetadataType.TEXT,
    },
    {
      name: 'observacao',
      label: 'Observação',
      type: FieldMetadataType.TEXT,
    },
    {
      name: 'aceite',
      label: 'Aceite (Sim ou Não)',
      type: FieldMetadataType.BOOLEAN,
    },
  ],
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

const DEAL_RULES = [
  {
    objectNameSingular: 'negociacao',
    stageFieldName: 'status',
    stageValue: 'PROPOSTA',
    requiredFieldNames: ['propostaInicial', 'aviso:dadosBancarios'],
  },
  {
    objectNameSingular: 'negociacao',
    stageFieldName: 'status',
    stageValue: 'FECHADO',
    requiredFieldNames: ['valorCedente', 'dadosBancarios', 'aviso:observacao'],
  },
];

const ANALYSIS_RULES = [
  {
    objectNameSingular: 'analiseJuridica',
    stageFieldName: 'status',
    stageValue: 'DUE',
    requiredFieldNames: ['negociacao:aceite', 'documento:CALCULO_ATUALIZADO'],
  },
];

const setup = ({
  rules,
  records,
  deals = [],
  presentDocumentTypes = new Set<string>(),
}: {
  rules: Record<string, unknown>[];
  records: Record<string, Record<string, unknown>[]>;
  deals?: Record<string, unknown>[];
  presentDocumentTypes?: Set<string>;
}) => {
  const repositories: Record<string, { find: jest.Mock }> = {
    regraEtapa: { find: jest.fn().mockResolvedValue(rules) },
    analiseJuridica: {
      find: jest.fn().mockResolvedValue(records.analiseJuridica ?? []),
    },
    negociacao: {
      find: jest.fn((args: { where: { id: { value: string[] } } }) =>
        Promise.resolve(
          [...(records.negociacao ?? []), ...deals].filter((record) =>
            args.where.id.value.includes(record.id as string),
          ),
        ),
      ),
    },
  };

  const documentFolderService = {
    getFolderContext: jest.fn().mockResolvedValue({
      documentTypeLabelByValue: new Map([
        ['CALCULO_ATUALIZADO', 'Cálculo atualizado'],
      ]),
    }),
    getDocumentTypesForRecords: jest.fn(
      ({ records: recordsToCount }: { records: { id: string }[] }) =>
        Promise.resolve(
          new Map(
            recordsToCount.map((record) => [record.id, presentDocumentTypes]),
          ),
        ),
    ),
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
    documentFolderService as unknown as PrecaturDocumentFolderService,
  );

  return { service };
};

const checkDeal = (
  service: PrecaturStageRuleValidatorService,
  stageValue: string,
) =>
  service.checkStageMove({
    authContext: AUTH,
    objectName: 'negociacao',
    recordId: 'deal-id',
    stageFieldName: 'status',
    stageValue,
  });

describe('PrecaturStageRuleValidatorService — checkStageMove', () => {
  it('should list every missing field of the skipped stages, in order, plus the advisory ones', async () => {
    const { service } = setup({
      rules: DEAL_RULES,
      records: {
        negociacao: [{ id: 'deal-id', status: 'EM_NEGOCIACAO' }],
      },
    });

    const check = await checkDeal(service, 'FECHADO');

    expect(check).toEqual({
      stageFieldName: 'status',
      stageValue: 'FECHADO',
      stageLabel: 'Fechado',
      missingItems: [
        {
          kind: 'field',
          name: 'propostaInicial',
          label: 'Proposta Inicial ($)',
        },
        { kind: 'field', name: 'valorCedente', label: 'Valor Cedente' },
        { kind: 'field', name: 'dadosBancarios', label: 'Dados Bancários' },
      ],
      // "dadosBancarios" já trava: não aparece também como recomendado
      advisoryItems: [
        { kind: 'field', name: 'observacao', label: 'Observação' },
      ],
      dealId: null,
    });
  });

  it('should keep the error message of the stage change unchanged', async () => {
    const { service } = setup({
      rules: DEAL_RULES,
      records: {
        negociacao: [{ id: 'deal-id', status: 'EM_NEGOCIACAO' }],
      },
    });

    await expect(
      service.validateStageChange({
        authContext: AUTH,
        objectName: 'negociacao',
        recordIds: ['deal-id'],
        data: { status: 'FECHADO' },
      }),
    ).rejects.toThrow(
      'Missing required fields for stage FECHADO: Proposta Inicial ($), Valor Cedente, Dados Bancários',
    );
  });

  it('should leave out the fields already filled', async () => {
    const { service } = setup({
      rules: DEAL_RULES,
      records: {
        negociacao: [
          {
            id: 'deal-id',
            status: 'PROPOSTA',
            valorCedente: { amountMicros: 1_000_000, currencyCode: 'BRL' },
            observacao: 'ok',
          },
        ],
      },
    });

    const check = await checkDeal(service, 'FECHADO');

    expect(check?.missingItems).toEqual([
      { kind: 'field', name: 'dadosBancarios', label: 'Dados Bancários' },
    ]);
    expect(check?.advisoryItems).toEqual([]);
  });

  it('should ask nothing to go back', async () => {
    const { service } = setup({
      rules: DEAL_RULES,
      records: { negociacao: [{ id: 'deal-id', status: 'FECHADO' }] },
    });

    const check = await checkDeal(service, 'PROPOSTA');

    expect(check?.missingItems).toEqual([]);
  });

  it('should return null when the stage does not exist', async () => {
    const { service } = setup({
      rules: DEAL_RULES,
      records: {
        negociacao: [{ id: 'deal-id', status: 'EM_NEGOCIACAO' }],
      },
    });

    await expect(checkDeal(service, 'NAO_EXISTE')).resolves.toBeNull();
  });

  it('should list the deal field and the document of the analysis, with the deal id', async () => {
    const { service } = setup({
      rules: ANALYSIS_RULES,
      records: {
        analiseJuridica: [
          {
            id: 'analysis-id',
            status: 'PRE_ANALISE_FINALIZADA',
            negociacaoId: 'deal-id',
          },
        ],
      },
      deals: [{ id: 'deal-id', aceite: false }],
    });

    const check = await service.checkStageMove({
      authContext: AUTH,
      objectName: 'analiseJuridica',
      recordId: 'analysis-id',
      stageFieldName: 'status',
      stageValue: 'DUE',
    });

    expect(check?.missingItems).toEqual([
      { kind: 'dealField', name: 'aceite', label: 'Aceite (Sim ou Não)' },
      {
        kind: 'document',
        name: 'CALCULO_ATUALIZADO',
        label: 'Cálculo atualizado',
      },
    ]);
    expect(check?.dealId).toBe('deal-id');

    await expect(
      service.validateStageChange({
        authContext: AUTH,
        objectName: 'analiseJuridica',
        recordIds: ['analysis-id'],
        data: { status: 'DUE' },
      }),
    ).rejects.toThrow(
      'Missing required fields for stage DUE: Aceite (Sim ou Não) (no negócio), documento Cálculo atualizado',
    );
  });

  it('should drop the document once it is in the folder', async () => {
    const { service } = setup({
      rules: ANALYSIS_RULES,
      records: {
        analiseJuridica: [
          {
            id: 'analysis-id',
            status: 'PRE_ANALISE_FINALIZADA',
            negociacaoId: 'deal-id',
          },
        ],
      },
      deals: [{ id: 'deal-id', aceite: true }],
      presentDocumentTypes: new Set(['CALCULO_ATUALIZADO']),
    });

    const check = await service.checkStageMove({
      authContext: AUTH,
      objectName: 'analiseJuridica',
      recordId: 'analysis-id',
      stageFieldName: 'status',
      stageValue: 'DUE',
    });

    expect(check?.missingItems).toEqual([]);
  });
});
