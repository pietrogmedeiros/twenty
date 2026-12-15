import { type FlatObjectMetadata } from 'src/engine/metadata-modules/flat-object-metadata/types/flat-object-metadata.type';
import { PrecaturContactDateListener } from 'src/modules/precatur-contact-date/listeners/precatur-contact-date.listener';
import { type PrecaturContactDateService } from 'src/modules/precatur-contact-date/services/precatur-contact-date.service';
import { type PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

const buildPayload = (events: unknown[]) =>
  ({
    name: 'negociacao.updated',
    workspaceId: 'workspace-id',
    objectMetadata: { nameSingular: 'negociacao' } as FlatObjectMetadata,
    events,
  }) as never;

const checkEvent = (id: string, workspaceMemberId?: string) => ({
  workspaceMemberId,
  properties: {
    before: { id, contatoRealizado: false, dataContato: null },
    after: { id, contatoRealizado: true, dataContato: null },
    diff: { contatoRealizado: { before: false, after: true } },
  },
});

const setup = ({ isMigrationModeActive = false } = {}) => {
  const precaturContactDateService = {
    applyChanges: jest.fn().mockResolvedValue(undefined),
  };

  return {
    listener: new PrecaturContactDateListener(
      {
        isActive: jest.fn().mockResolvedValue(isMigrationModeActive),
      } as unknown as PrecaturMigrationModeService,
      precaturContactDateService as unknown as PrecaturContactDateService,
    ),
    applyChanges: precaturContactDateService.applyChanges,
  };
};

describe('PrecaturContactDateListener', () => {
  it('should write in the name of who checked, one call per person', async () => {
    const { listener, applyChanges } = setup();

    await listener.handleUpdatedEvent(
      buildPayload([
        checkEvent('a', 'ana-id'),
        checkEvent('b', 'ana-id'),
        checkEvent('c', 'bia-id'),
      ]),
    );

    expect(applyChanges).toHaveBeenCalledTimes(2);
    expect(applyChanges).toHaveBeenCalledWith(
      expect.objectContaining({
        actorMemberId: 'ana-id',
        changes: [
          expect.objectContaining({ recordId: 'a' }),
          expect.objectContaining({ recordId: 'b' }),
        ],
      }),
    );
    expect(applyChanges).toHaveBeenCalledWith(
      expect.objectContaining({
        actorMemberId: 'bia-id',
        changes: [expect.objectContaining({ recordId: 'c' })],
      }),
    );
  });

  it('should do nothing while migration mode is on', async () => {
    const { listener, applyChanges } = setup({ isMigrationModeActive: true });

    await listener.handleUpdatedEvent(buildPayload([checkEvent('a')]));

    expect(applyChanges).not.toHaveBeenCalled();
  });

  it('should not call the service when nothing changed', async () => {
    const { listener, applyChanges } = setup();

    await listener.handleUpdatedEvent(
      buildPayload([
        {
          properties: {
            before: { id: 'a', name: 'A' },
            after: { id: 'a', name: 'B' },
            diff: { name: { before: 'A', after: 'B' } },
          },
        },
      ]),
    );

    expect(applyChanges).not.toHaveBeenCalled();
  });
});
