import { Test, type TestingModule } from '@nestjs/testing';

import { type ObjectsPermissions } from 'twenty-shared/types';

import { FileUrlService } from 'src/engine/core-modules/file/file-url/file-url.service';
import { SearchService } from 'src/engine/core-modules/search/services/search.service';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';
import { type FlatEntityMaps } from 'src/engine/metadata-modules/flat-entity/types/flat-entity-maps.type';
import { type FlatFieldMetadata } from 'src/engine/metadata-modules/flat-field-metadata/types/flat-field-metadata.type';
import { type FlatObjectMetadata } from 'src/engine/metadata-modules/flat-object-metadata/types/flat-object-metadata.type';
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

const buildObject = (id: string, nameSingular: string) =>
  ({
    id,
    nameSingular,
    isSystem: false,
    isActive: true,
    isSearchable: true,
    universalIdentifier: `${id}-universal-identifier`,
  }) as unknown as FlatObjectMetadata;

const READABLE_OBJECT = buildObject('object-readable', 'negociacao');
const FORBIDDEN_OBJECT = buildObject('object-forbidden', 'loteMigracao');

// Perfil que lê a negociação e não lê o lote de migração
const ROLE_PERMISSIONS = {
  'object-readable': { canReadObjectRecords: true },
  'object-forbidden': { canReadObjectRecords: false },
} as unknown as ObjectsPermissions;

describe('SearchService.getAllRecordsWithObjectMetadataItems (permissões)', () => {
  let service: SearchService;
  let searchedObjectNames: string[];

  beforeEach(async () => {
    searchedObjectNames = [];

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SearchService,
        {
          provide: GlobalWorkspaceOrmManager,
          useValue: {
            executeInWorkspaceContext: (fn: () => unknown) => fn(),
            getRepository: async () => ({
              objectRecordsPermissions: ROLE_PERMISSIONS,
            }),
          },
        },
        { provide: FileUrlService, useValue: {} },
        { provide: TwentyConfigService, useValue: { get: () => false } },
      ],
    }).compile();

    service = module.get<SearchService>(SearchService);

    jest
      .spyOn(service, 'buildSearchQueryAndGetRecordsWithFallback')
      .mockImplementation(async ({ flatObjectMetadata }) => {
        searchedObjectNames.push(flatObjectMetadata.nameSingular);

        if (flatObjectMetadata.nameSingular === 'loteMigracao') {
          // O que a consulta real faz para o perfil sem leitura
          throw new Error(
            'Entity performing the request does not have permission',
          );
        }

        return [{ id: `${flatObjectMetadata.nameSingular}-1` }];
      });
  });

  it('pula o objeto sem leitura e devolve os demais, sem derrubar a busca', async () => {
    const results = await service.getAllRecordsWithObjectMetadataItems({
      flatObjectMetadatas: [READABLE_OBJECT, FORBIDDEN_OBJECT],
      flatFieldMetadataMaps: {} as FlatEntityMaps<FlatFieldMetadata>,
      searchInput: 'teste',
      limit: 10,
      workspaceId: 'workspace-id',
    });

    expect(searchedObjectNames).toEqual(['negociacao']);
    expect(
      results.map(({ objectMetadataItem, records }) => [
        objectMetadataItem.nameSingular,
        records.length,
      ]),
    ).toEqual([
      ['negociacao', 1],
      ['loteMigracao', 0],
    ]);
  });
});
