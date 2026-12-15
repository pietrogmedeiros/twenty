import { IsNull, Not } from 'typeorm';

import { getFlatFieldsFromFlatObjectMetadata } from 'src/engine/api/graphql/workspace-schema-builder/utils/get-flat-fields-for-flat-object-metadata.util';
import { type WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { type FlatObjectMetadata } from 'src/engine/metadata-modules/flat-object-metadata/types/flat-object-metadata.type';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { PrecaturContactDateService } from 'src/modules/precatur-contact-date/services/precatur-contact-date.service';

jest.mock(
  'src/engine/api/graphql/workspace-schema-builder/utils/get-flat-fields-for-flat-object-metadata.util',
  () => ({ getFlatFieldsFromFlatObjectMetadata: jest.fn() }),
);
jest.mock('src/modules/precatur-actor/utils/build-precatur-actor.util', () => ({
  buildPrecaturActorAuthContext: jest.fn(() => ({})),
}));

const AT = new Date('2026-12-14T15:00:00.000Z');

const setup = ({
  fieldNames = ['contatoRealizado', 'dataContato'],
  found = { id: 'deal' } as unknown,
} = {}) => {
  jest
    .mocked(getFlatFieldsFromFlatObjectMetadata)
    .mockReturnValue(fieldNames.map((name) => ({ name })) as never);

  const repository = {
    findOneBy: jest.fn().mockResolvedValue(found),
    update: jest.fn().mockResolvedValue(undefined),
  };

  const service = new PrecaturContactDateService(
    {
      getOrRecomputeManyOrAllFlatEntityMaps: jest
        .fn()
        .mockResolvedValue({ flatFieldMetadataMaps: {} }),
    } as unknown as WorkspaceManyOrAllFlatEntityMapsCacheService,
    {
      executeInWorkspaceContext: jest.fn((callback: () => unknown) =>
        callback(),
      ),
      getRepository: jest.fn().mockResolvedValue(repository),
    } as unknown as GlobalWorkspaceOrmManager,
  );

  const apply = (action: 'stamp' | 'clear') =>
    service.applyChanges({
      workspaceId: 'workspace-id',
      objectMetadata: { nameSingular: 'negociacao' } as FlatObjectMetadata,
      changes: [{ recordId: 'deal', action, at: AT }],
      actorMemberId: 'ana-id',
    });

  return { apply, repository };
};

describe('PrecaturContactDateService', () => {
  it('should check the expected state, then write by id only', async () => {
    const { apply, repository } = setup();

    await apply('stamp');

    expect(repository.findOneBy).toHaveBeenCalledWith({
      id: 'deal',
      contatoRealizado: true,
      dataContato: IsNull(),
    });
    // Filtro só pelo id: o ORM relê com ele para montar o evento
    expect(repository.update).toHaveBeenCalledWith(
      { id: 'deal' },
      { dataContato: AT.toISOString() },
    );
  });

  it('should clear the date of an unchecked deal', async () => {
    const { apply, repository } = setup();

    await apply('clear');

    expect(repository.findOneBy).toHaveBeenCalledWith({
      id: 'deal',
      contatoRealizado: false,
      dataContato: Not(IsNull()),
    });
    expect(repository.update).toHaveBeenCalledWith(
      { id: 'deal' },
      { dataContato: null },
    );
  });

  it('should write nothing when the deal changed again meanwhile', async () => {
    const { apply, repository } = setup({ found: null });

    await apply('stamp');

    expect(repository.update).not.toHaveBeenCalled();
  });

  it('should skip workspaces without the fields', async () => {
    const { apply, repository } = setup({ fieldNames: ['contatoRealizado'] });

    await apply('stamp');

    expect(repository.findOneBy).not.toHaveBeenCalled();
    expect(repository.update).not.toHaveBeenCalled();
  });
});
