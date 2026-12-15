import { PrecaturSharedFieldsListener } from 'src/modules/precatur-shared-fields/listeners/precatur-shared-fields.listener';
import { type PrecaturSharedFieldsService } from 'src/modules/precatur-shared-fields/services/precatur-shared-fields.service';
import { type PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

const setup = ({ migrationMode = false } = {}) => {
  const migrationModeService = {
    isActive: jest.fn().mockResolvedValue(migrationMode),
  };
  const sharedFieldsService = { sync: jest.fn().mockResolvedValue(undefined) };
  const listener = new PrecaturSharedFieldsListener(
    migrationModeService as unknown as PrecaturMigrationModeService,
    sharedFieldsService as unknown as PrecaturSharedFieldsService,
  );

  return { listener, sharedFieldsService };
};

// oxlint-disable-next-line typescript/no-explicit-any
const batch = (events: Record<string, unknown>[]): any => ({
  workspaceId: 'ws',
  events,
});

describe('PrecaturSharedFieldsListener', () => {
  it('should do nothing in migration mode', async () => {
    const { listener, sharedFieldsService } = setup({ migrationMode: true });

    await listener.handleDealUpdated(
      batch([
        {
          properties: {
            before: { id: 'deal-1', tags: null },
            after: { id: 'deal-1', tags: ['FEDERAL'] },
            diff: { tags: {} },
          },
        },
      ]),
    );

    expect(sharedFieldsService.sync).not.toHaveBeenCalled();
  });

  it('should map a deal change to dealToAnalysis', async () => {
    const { listener, sharedFieldsService } = setup();

    await listener.handleDealUpdated(
      batch([
        {
          workspaceMemberId: 'closer',
          properties: {
            before: { id: 'deal-1', tags: null },
            after: { id: 'deal-1', tags: ['FEDERAL'] },
            diff: { tags: {} },
          },
        },
      ]),
    );

    expect(sharedFieldsService.sync).toHaveBeenCalledWith('ws', [
      expect.objectContaining({
        dealId: 'deal-1',
        mode: 'dealToAnalysis',
        actorMemberId: 'closer',
      }),
    ]);
  });

  it('should map created, updated, restored and relinked analyses', async () => {
    const { listener, sharedFieldsService } = setup();
    const modes = async (call: Promise<void>) => {
      sharedFieldsService.sync.mockClear();
      await call;

      return sharedFieldsService.sync.mock.calls[0][1].map(
        ({ dealId, mode }: { dealId: string; mode: string }) =>
          `${dealId}:${mode}`,
      );
    };

    expect(
      await modes(
        listener.handleAnalysisCreated(
          batch([
            { properties: { after: { id: 'an-1', negociacaoId: 'deal-1' } } },
          ]),
        ),
      ),
    ).toEqual(['deal-1:preferAnalysis']);

    expect(
      await modes(
        listener.handleAnalysisUpdated(
          batch([
            {
              properties: {
                before: { id: 'an-1', negociacaoId: 'deal-1', esfera: null },
                after: {
                  id: 'an-1',
                  negociacaoId: 'deal-1',
                  esfera: ['FEDERAL'],
                },
                diff: { esfera: {} },
              },
            },
          ]),
        ),
      ),
    ).toEqual(['deal-1:analysisToDeal']);

    expect(
      await modes(
        listener.handleAnalysisRestored(
          batch([
            { properties: { after: { id: 'an-1', negociacaoId: 'deal-1' } } },
          ]),
        ),
      ),
    ).toEqual(['deal-1:preferDeal']);

    expect(
      await modes(
        listener.handleAnalysisUpdated(
          batch([
            {
              properties: {
                before: { id: 'an-1', negociacaoId: 'deal-1' },
                after: { id: 'an-1', negociacaoId: 'deal-2' },
              },
            },
          ]),
        ),
      ),
    ).toEqual(['deal-1:preferDeal', 'deal-2:preferDeal']);

    expect(
      await modes(
        listener.handleAnalysisDeleted(
          batch([
            { properties: { before: { id: 'an-1', negociacaoId: 'deal-1' } } },
          ]),
        ),
      ),
    ).toEqual(['deal-1:preferDeal']);
  });

  it('should not throw when the sync fails', async () => {
    const { listener, sharedFieldsService } = setup();

    sharedFieldsService.sync.mockRejectedValue(new Error('boom'));

    await expect(
      listener.handleAnalysisCreated(
        batch([
          { properties: { after: { id: 'an-1', negociacaoId: 'deal-1' } } },
        ]),
      ),
    ).resolves.toBeUndefined();
  });
});
