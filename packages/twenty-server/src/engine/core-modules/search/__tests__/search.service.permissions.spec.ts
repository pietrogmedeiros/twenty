import { Test, type TestingModule } from '@nestjs/testing';

import { FileUrlService } from 'src/engine/core-modules/file/file-url/file-url.service';
import { SearchService } from 'src/engine/core-modules/search/services/search.service';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';
import { type FlatEntityMaps } from 'src/engine/metadata-modules/flat-entity/types/flat-entity-maps.type';
import { type FlatFieldMetadata } from 'src/engine/metadata-modules/flat-field-metadata/types/flat-field-metadata.type';
import { type FlatObjectMetadata } from 'src/engine/metadata-modules/flat-object-metadata/types/flat-object-metadata.type';
import {
  PermissionsException,
  PermissionsExceptionCode,
  PermissionsExceptionMessage,
} from 'src/engine/metadata-modules/permissions/permissions.exception';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';

jest.mock(
  'src/engine/twenty-orm/storage/orm-workspace-context.storage',
  () => ({
    getWorkspaceContext: () => ({
      authContext: {},
      userWorkspaceRoleMap: {},
      apiKeyRoleMap: {},
    }),
  }),
);

jest.mock(
  'src/engine/twenty-orm/utils/resolve-role-permission-config.util',
  () => ({
    resolveRolePermissionConfig: () => ({ intersectionOf: ['role-id'] }),
  }),
);

const buildObject = (nameSingular: string) =>
  ({
    id: `${nameSingular}-id`,
    nameSingular,
    isSystem: false,
    isActive: true,
    isSearchable: true,
    universalIdentifier: `${nameSingular}-universal-identifier`,
  }) as unknown as FlatObjectMetadata;

const permissionDenied = () =>
  new PermissionsException(
    PermissionsExceptionMessage.PERMISSION_DENIED,
    PermissionsExceptionCode.PERMISSION_DENIED,
  );

describe('SearchService.getAllRecordsWithObjectMetadataItems (permissões)', () => {
  let service: SearchService;
  let errorByObjectName: Record<string, Error>;

  const search = (objectNames: string[]) =>
    service.getAllRecordsWithObjectMetadataItems({
      flatObjectMetadatas: objectNames.map(buildObject),
      flatFieldMetadataMaps: {} as FlatEntityMaps<FlatFieldMetadata>,
      searchInput: 'teste',
      limit: 10,
      workspaceId: 'workspace-id',
    });

  const summarize = (
    results: Awaited<
      ReturnType<SearchService['getAllRecordsWithObjectMetadataItems']>
    >,
  ) =>
    results.map(({ objectMetadataItem, records }) => [
      objectMetadataItem.nameSingular,
      records.length,
    ]);

  beforeEach(async () => {
    errorByObjectName = {};

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SearchService,
        {
          provide: GlobalWorkspaceOrmManager,
          useValue: {
            executeInWorkspaceContext: (fn: () => unknown) => fn(),
            getRepository: async () => ({}),
          },
        },
        { provide: FileUrlService, useValue: {} },
        { provide: TwentyConfigService, useValue: { get: () => false } },
      ],
    }).compile();

    service = module.get<SearchService>(SearchService);

    // A checagem real de permissão roda dentro da consulta, antes do banco:
    // aqui ela é simulada lançando o mesmo erro que o ORM lança
    jest
      .spyOn(service, 'buildSearchQueryAndGetRecordsWithFallback')
      .mockImplementation(async ({ flatObjectMetadata }) => {
        const error = errorByObjectName[flatObjectMetadata.nameSingular];

        if (error !== undefined) {
          throw error;
        }

        return [{ id: `${flatObjectMetadata.nameSingular}-1` }];
      });
  });

  it('objeto sem leitura fica sem resultado e os demais aparecem', async () => {
    errorByObjectName.loteMigracao = permissionDenied();

    expect(summarize(await search(['negociacao', 'loteMigracao']))).toEqual([
      ['negociacao', 1],
      ['loteMigracao', 0],
    ]);
  });

  it('campo bloqueado (mesmo PERMISSION_DENIED) também não derruba a busca', async () => {
    errorByObjectName.analiseJuridica = permissionDenied();

    expect(
      summarize(
        await search([
          'pessoa',
          'negociacao',
          'analiseJuridica',
          'precatorio',
          'tarefa',
          'nota',
        ]),
      ),
    ).toEqual([
      ['pessoa', 1],
      ['negociacao', 1],
      ['analiseJuridica', 0],
      ['precatorio', 1],
      ['tarefa', 1],
      ['nota', 1],
    ]);
  });

  it('erro que não é de permissão continua derrubando a busca', async () => {
    errorByObjectName.loteMigracao = new Error('falha no banco');

    await expect(search(['negociacao', 'loteMigracao'])).rejects.toThrow(
      'falha no banco',
    );
  });

  it('outro erro de permissão (perfil sem permissões carregadas) continua subindo', async () => {
    errorByObjectName.negociacao = new PermissionsException(
      'No permissions found for role in datasource',
      PermissionsExceptionCode.NO_PERMISSIONS_FOUND_IN_DATASOURCE,
    );

    await expect(search(['negociacao'])).rejects.toBeInstanceOf(
      PermissionsException,
    );
  });
});
