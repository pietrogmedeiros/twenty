import { type FlatObjectMetadata } from 'src/engine/metadata-modules/flat-object-metadata/types/flat-object-metadata.type';
import { type PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';
import { PrecaturStageEntryListener } from 'src/modules/precatur-stage-entry/listeners/precatur-stage-entry.listener';
import { type PrecaturStageEntryService } from 'src/modules/precatur-stage-entry/services/precatur-stage-entry.service';

const buildPayload = <TEvent>(nameSingular: string, events: TEvent[]) => ({
  name: `${nameSingular}.updated`,
  workspaceId: 'workspace-id',
  objectMetadata: { nameSingular } as FlatObjectMetadata,
  events,
});

const setup = ({ isMigrationModeActive = false } = {}) => {
  const precaturMigrationModeService = {
    isActive: jest.fn().mockResolvedValue(isMigrationModeActive),
  };
  const precaturStageEntryService = {
    stampStageEntry: jest.fn().mockResolvedValue(undefined),
  };

  return {
    listener: new PrecaturStageEntryListener(
      precaturMigrationModeService as unknown as PrecaturMigrationModeService,
      precaturStageEntryService as unknown as PrecaturStageEntryService,
    ),
    stampStageEntry: precaturStageEntryService.stampStageEntry,
  };
};

const updateEvent = (
  id: string,
  before: Record<string, unknown>,
  after: Record<string, unknown>,
) =>
  ({
    properties: {
      before: { id, ...before },
      after: { id, ...after },
      diff: Object.fromEntries(
        Object.keys(after)
          .filter((key) => before[key] !== after[key])
          .map((key) => [key, { before: before[key], after: after[key] }]),
      ),
    },
  }) as never;

describe('PrecaturStageEntryListener', () => {
  it('should stamp only records whose stage changed', async () => {
    const { listener, stampStageEntry } = setup();

    await listener.handleUpdatedEvent(
      buildPayload('negociacao', [
        updateEvent(
          'moved',
          { status: 'EM_NEGOCIACAO' },
          { status: 'JURIDICO' },
        ),
        updateEvent('edited', { name: 'A' }, { name: 'B' }),
      ]),
    );

    expect(stampStageEntry).toHaveBeenCalledWith(
      expect.objectContaining({ recordIds: ['moved'] }),
    );
  });

  it('should use the configured stage field of each funnel', async () => {
    const { listener, stampStageEntry } = setup();

    await listener.handleUpdatedEvent(
      buildPayload('acompanhamentoPosCompra', [
        updateEvent('case', { etapa: 'PETICIONAR' }, { etapa: 'HOMOLOGADA' }),
      ]),
    );

    expect(stampStageEntry).toHaveBeenCalledWith(
      expect.objectContaining({ recordIds: ['case'] }),
    );
  });

  it('should stamp records created already in a stage', async () => {
    const { listener, stampStageEntry } = setup();

    await listener.handleCreatedEvent(
      buildPayload('analiseJuridica', [
        { properties: { after: { id: 'new', status: 'PENDENTE' } } } as never,
      ]),
    );

    expect(stampStageEntry).toHaveBeenCalledWith(
      expect.objectContaining({ recordIds: ['new'] }),
    );
  });

  it('should keep the dates sent by the migration while migration mode is on', async () => {
    const { listener, stampStageEntry } = setup({
      isMigrationModeActive: true,
    });

    await listener.handleCreatedEvent(
      buildPayload('analiseJuridica', [
        { properties: { after: { id: 'new', status: 'PENDENTE' } } } as never,
      ]),
    );

    expect(stampStageEntry).not.toHaveBeenCalled();
  });

  it('should ignore objects that are not funnels', async () => {
    const { listener, stampStageEntry } = setup();

    await listener.handleUpdatedEvent(
      buildPayload('person', [
        updateEvent('person-id', { status: 'A' }, { status: 'B' }),
      ]),
    );

    expect(stampStageEntry).not.toHaveBeenCalled();
  });
  it('should stamp in the name of who changed the stage, one call per person', async () => {
    const { listener, stampStageEntry } = setup();
    const byMember = (event: object, workspaceMemberId?: string) =>
      ({ ...(event as object), workspaceMemberId }) as never;

    await listener.handleUpdatedEvent(
      buildPayload('negociacao', [
        byMember(
          updateEvent('a', { status: 'NOVO_LEAD' }, { status: 'QUALIFICACAO' }),
          'ana-id',
        ),
        byMember(
          updateEvent('b', { status: 'NOVO_LEAD' }, { status: 'PERDIDO' }),
          'bia-id',
        ),
        byMember(
          updateEvent('c', { status: 'NOVO_LEAD' }, { status: 'PERDIDO' }),
        ),
      ]),
    );

    expect(stampStageEntry).toHaveBeenCalledTimes(3);
    expect(stampStageEntry).toHaveBeenCalledWith(
      expect.objectContaining({ recordIds: ['a'], actorMemberId: 'ana-id' }),
    );
    expect(stampStageEntry).toHaveBeenCalledWith(
      expect.objectContaining({ recordIds: ['b'], actorMemberId: 'bia-id' }),
    );
    expect(stampStageEntry).toHaveBeenCalledWith(
      expect.objectContaining({ recordIds: ['c'], actorMemberId: undefined }),
    );
  });
});
