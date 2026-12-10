import { PrecaturDocumentReminderListener } from 'src/modules/precatur-document-reminders/listeners/precatur-document-reminder.listener';
import { type PrecaturDocumentReminderService } from 'src/modules/precatur-document-reminders/services/precatur-document-reminder.service';
import { type PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

const WORKSPACE_ID = 'workspace-id';

const setup = ({ migrationMode = false } = {}) => {
  const reminderService = {
    startForAcceptedDeals: jest.fn().mockResolvedValue(undefined),
    startIfDealAccepted: jest.fn().mockResolvedValue(undefined),
  };
  const migrationModeService = {
    isActive: jest.fn().mockResolvedValue(migrationMode),
  };

  return {
    listener: new PrecaturDocumentReminderListener(
      migrationModeService as unknown as PrecaturMigrationModeService,
      reminderService as unknown as PrecaturDocumentReminderService,
    ),
    reminderService,
  };
};

const updateBatch = (
  events: {
    before: Record<string, unknown>;
    after: Record<string, unknown> & { id: string };
    diff: Record<string, unknown>;
  }[],
) =>
  ({
    workspaceId: WORKSPACE_ID,
    events: events.map((properties) => ({ properties })),
  }) as never;

describe('PrecaturDocumentReminderListener', () => {
  it('should start the reminder when the acceptance becomes true', async () => {
    const { listener, reminderService } = setup();

    await listener.handleDealUpdatedEvent(
      updateBatch([
        {
          before: { aceite: null },
          after: { id: 'accepted', aceite: true },
          diff: { aceite: { before: null, after: true } },
        },
        {
          before: { aceite: true },
          after: { id: 'refused', aceite: false },
          diff: { aceite: { before: true, after: false } },
        },
        {
          before: { aceite: true, name: 'A' },
          after: { id: 'renamed', aceite: true, name: 'B' },
          diff: { name: { before: 'A', after: 'B' } },
        },
      ]),
    );

    expect(reminderService.startForAcceptedDeals).toHaveBeenCalledWith(
      WORKSPACE_ID,
      ['accepted'],
    );
  });

  it('should check the deal acceptance when an analysis is created', async () => {
    const { listener, reminderService } = setup();

    await listener.handleAnalysisCreatedEvent({
      workspaceId: WORKSPACE_ID,
      events: [
        { properties: { after: { id: 'with-deal', negociacaoId: 'deal-id' } } },
        { properties: { after: { id: 'without-deal', negociacaoId: null } } },
      ],
    } as never);

    expect(reminderService.startIfDealAccepted).toHaveBeenCalledWith(
      WORKSPACE_ID,
      ['with-deal'],
    );
  });

  it('should check the deal acceptance when an analysis is linked to a deal', async () => {
    const { listener, reminderService } = setup();

    await listener.handleAnalysisUpdatedEvent(
      updateBatch([
        {
          before: { negociacaoId: null },
          after: { id: 'linked', negociacaoId: 'deal-id' },
          diff: { negociacaoId: { before: null, after: 'deal-id' } },
        },
        {
          before: { status: 'PRE_ANALISE_AUTOMATICA' },
          after: {
            id: 'moved',
            status: 'PRE_ANALISE_AUTOMATICA',
            negociacaoId: 'deal-id',
          },
          diff: { status: { before: 'DUE', after: 'PRE_ANALISE_AUTOMATICA' } },
        },
      ]),
    );

    expect(reminderService.startIfDealAccepted).toHaveBeenCalledWith(
      WORKSPACE_ID,
      ['linked'],
    );
  });

  it('should check the deal acceptance when an analysis leaves the commercial loss', async () => {
    const { listener, reminderService } = setup();

    await listener.handleAnalysisUpdatedEvent(
      updateBatch([
        {
          before: { status: 'PERDIDO_COMERCIAL' },
          after: { id: 'recovered', status: 'DUE', negociacaoId: 'deal-id' },
          diff: { status: { before: 'PERDIDO_COMERCIAL', after: 'DUE' } },
        },
        {
          before: { status: 'DUE' },
          after: {
            id: 'lost',
            status: 'PERDIDO_COMERCIAL',
            negociacaoId: 'deal-id',
          },
          diff: { status: { before: 'DUE', after: 'PERDIDO_COMERCIAL' } },
        },
      ]),
    );

    expect(reminderService.startIfDealAccepted).toHaveBeenCalledWith(
      WORKSPACE_ID,
      ['recovered'],
    );
  });

  it('should do nothing in migration mode', async () => {
    const { listener, reminderService } = setup({ migrationMode: true });

    await listener.handleDealUpdatedEvent(
      updateBatch([
        {
          before: { aceite: null },
          after: { id: 'accepted', aceite: true },
          diff: { aceite: { before: null, after: true } },
        },
      ]),
    );

    expect(reminderService.startForAcceptedDeals).not.toHaveBeenCalled();
  });
});
