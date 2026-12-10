import { FindOperator } from 'typeorm';

import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { type PrecaturChatSystemMessageService } from 'src/modules/precatur-chat/services/precatur-chat-system-message.service';
import { PrecaturDocumentReminderService } from 'src/modules/precatur-document-reminders/services/precatur-document-reminder.service';
import { type PrecaturDocumentFolderService } from 'src/modules/precatur-documents/services/precatur-document-folder.service';

const WORKSPACE_ID = 'workspace-id';

type Row = Record<string, unknown> & { id: string };

// Repositório em memória: entende `where` com valor simples ou In(...),
// `order: { createdAt: 'DESC' }` e `take`
const createRepository = (rows: Row[]) => {
  const matches = (row: Row, where: Record<string, unknown> = {}) =>
    Object.entries(where).every(([key, expected]) =>
      expected instanceof FindOperator
        ? (expected.value as unknown[]).includes(row[key])
        : row[key] === expected,
    );

  return {
    rows,
    find: jest.fn(
      async ({
        where,
        order,
        take,
      }: {
        where?: Record<string, unknown>;
        order?: Record<string, 'ASC' | 'DESC'>;
        take?: number;
      }) => {
        let found = rows.filter((row) => matches(row, where));

        if (order?.createdAt === 'DESC') {
          found = [...found].sort((a, b) =>
            String(b.createdAt).localeCompare(String(a.createdAt)),
          );
        }

        return take === undefined ? found : found.slice(0, take);
      },
    ),
    findOne: jest.fn(
      async ({ where }: { where?: Record<string, unknown> }) =>
        rows.find((row) => matches(row, where)) ?? null,
    ),
    update: jest.fn(
      async (
        where: Record<string, unknown>,
        values: Record<string, unknown>,
      ) => {
        for (const row of rows.filter((candidate) =>
          matches(candidate, where),
        )) {
          Object.assign(row, values);
        }
      },
    ),
  };
};

const analysis = (overrides: Partial<Row> & { id: string }): Row => ({
  name: 'Análise',
  status: 'PRE_ANALISE_AUTOMATICA',
  negociacaoId: 'deal-id',
  precatorioId: null,
  cobrancaDocumentos: null,
  cobrancaDocumentosEnviadas: null,
  cobrancaDocumentosUltimaEm: null,
  createdAt: '2026-12-01T10:00:00.000Z',
  ...overrides,
});

const deal = (overrides: Partial<Row> & { id: string }): Row => ({
  name: 'Maria Exemplo',
  responsavelComercialId: 'member-id',
  aceite: true,
  ...overrides,
});

const setup = ({
  analyses = [],
  deals = [],
}: {
  analyses?: Row[];
  deals?: Row[];
} = {}) => {
  const repositories: Record<string, ReturnType<typeof createRepository>> = {
    analiseJuridica: createRepository(analyses),
    negociacao: createRepository(deals),
    workspaceMember: createRepository([
      { id: 'member-id', name: { firstName: 'Ana', lastName: 'Closer' } },
    ]),
    configuracaoPrecatur: createRepository([]),
  };

  const globalWorkspaceOrmManager = {
    executeInWorkspaceContext: jest.fn((callback: () => unknown) => callback()),
    getRepository: jest.fn((_workspaceId: string, objectName: string) =>
      Promise.resolve(repositories[objectName]),
    ),
  } as unknown as GlobalWorkspaceOrmManager;

  const folderService = {
    getFolderContext: jest.fn().mockResolvedValue({
      documentTypeLabelByValue: new Map([
        ['DOCUMENTO_PESSOAL', 'Documento pessoal'],
      ]),
    }),
    getRequiredDocumentRuleItems: jest
      .fn()
      .mockResolvedValue(['documento:DOCUMENTO_PESSOAL']),
    getDocumentTypesForAnalyses: jest.fn().mockResolvedValue(new Map()),
    withDealCivilStatus: jest.fn(
      async ({ records }: { records: Row[] }) => records,
    ),
    withPrecatorioNumber: jest.fn(
      async ({ records }: { records: Row[] }) => records,
    ),
  } as unknown as PrecaturDocumentFolderService;

  const chatService = {
    post: jest.fn().mockResolvedValue(undefined),
  };

  return {
    service: new PrecaturDocumentReminderService(
      globalWorkspaceOrmManager,
      folderService,
      chatService as unknown as PrecaturChatSystemMessageService,
    ),
    repositories,
    chatService,
  };
};

const ACTIVE = {
  cobrancaDocumentos: 'COBRANDO',
  cobrancaDocumentosEnviadas: 0,
  cobrancaDocumentosUltimaEm: null,
};

describe('PrecaturDocumentReminderService', () => {
  describe('startForAcceptedDeals', () => {
    it('should start on the latest analysis of an accepted deal', async () => {
      const older = analysis({
        id: 'older',
        createdAt: '2026-11-01T10:00:00.000Z',
      });
      const latest = analysis({
        id: 'latest',
        createdAt: '2026-12-01T10:00:00.000Z',
      });
      const { service } = setup({
        analyses: [older, latest],
        deals: [deal({ id: 'deal-id' })],
      });

      await service.startForAcceptedDeals(WORKSPACE_ID, ['deal-id']);

      expect(latest).toMatchObject(ACTIVE);
      expect(older.cobrancaDocumentos).toBeNull();
    });

    it('should restart the count when the acceptance comes back', async () => {
      const latest = analysis({
        id: 'latest',
        cobrancaDocumentos: 'ESCALADA',
        cobrancaDocumentosEnviadas: 5,
        cobrancaDocumentosUltimaEm: '2026-12-05',
      });
      const { service } = setup({
        analyses: [latest],
        deals: [deal({ id: 'deal-id' })],
      });

      await service.startForAcceptedDeals(WORKSPACE_ID, ['deal-id']);

      expect(latest).toMatchObject(ACTIVE);
    });

    it('should stop the reminder of another analysis of the same deal', async () => {
      const older = analysis({
        id: 'older',
        cobrancaDocumentos: 'COBRANDO',
        createdAt: '2026-11-01T10:00:00.000Z',
      });
      const latest = analysis({ id: 'latest' });
      const { service } = setup({
        analyses: [older, latest],
        deals: [deal({ id: 'deal-id' })],
      });

      await service.startForAcceptedDeals(WORKSPACE_ID, ['deal-id']);

      expect(latest.cobrancaDocumentos).toBe('COBRANDO');
      expect(older.cobrancaDocumentos).toBeNull();
    });

    it('should not start when the deal has no acceptance', async () => {
      const latest = analysis({ id: 'latest' });
      const { service, repositories } = setup({
        analyses: [latest],
        deals: [deal({ id: 'deal-id', aceite: false })],
      });

      await service.startForAcceptedDeals(WORKSPACE_ID, ['deal-id']);

      expect(latest.cobrancaDocumentos).toBeNull();
      expect(repositories.analiseJuridica.update).not.toHaveBeenCalled();
    });

    it('should not start when the latest analysis has a final decision', async () => {
      const latest = analysis({ id: 'latest', status: 'APROVADO' });
      const { service } = setup({
        analyses: [latest],
        deals: [deal({ id: 'deal-id' })],
      });

      await service.startForAcceptedDeals(WORKSPACE_ID, ['deal-id']);

      expect(latest.cobrancaDocumentos).toBeNull();
    });

    it('should do nothing when the deal has no analysis yet', async () => {
      const { service, repositories } = setup({
        deals: [deal({ id: 'deal-id' })],
      });

      await service.startForAcceptedDeals(WORKSPACE_ID, ['deal-id']);

      expect(repositories.analiseJuridica.update).not.toHaveBeenCalled();
    });
  });

  describe('startIfDealAccepted', () => {
    it('should start on a new analysis of a deal that already has the acceptance', async () => {
      const created = analysis({ id: 'created' });
      const { service } = setup({
        analyses: [created],
        deals: [deal({ id: 'deal-id' })],
      });

      await service.startIfDealAccepted(WORKSPACE_ID, ['created']);

      expect(created).toMatchObject(ACTIVE);
    });

    it('should not start when the deal has no acceptance', async () => {
      const created = analysis({ id: 'created' });
      const { service } = setup({
        analyses: [created],
        deals: [deal({ id: 'deal-id', aceite: null })],
      });

      await service.startIfDealAccepted(WORKSPACE_ID, ['created']);

      expect(created.cobrancaDocumentos).toBeNull();
    });

    it('should not start on an analysis that is not the latest of the deal', async () => {
      const older = analysis({
        id: 'older',
        createdAt: '2026-11-01T10:00:00.000Z',
      });
      const latest = analysis({ id: 'latest' });
      const { service } = setup({
        analyses: [older, latest],
        deals: [deal({ id: 'deal-id' })],
      });

      await service.startIfDealAccepted(WORKSPACE_ID, ['older']);

      expect(older.cobrancaDocumentos).toBeNull();
    });

    it('should not restart a reminder that is already running', async () => {
      const running = analysis({
        id: 'running',
        cobrancaDocumentos: 'COBRANDO',
        cobrancaDocumentosEnviadas: 3,
      });
      const { service } = setup({
        analyses: [running],
        deals: [deal({ id: 'deal-id' })],
      });

      await service.startIfDealAccepted(WORKSPACE_ID, ['running']);

      expect(running.cobrancaDocumentosEnviadas).toBe(3);
    });
  });

  describe('paused stage', () => {
    it('should not start on an analysis lost in commercial', async () => {
      const lost = analysis({ id: 'lost', status: 'PERDIDO_COMERCIAL' });
      const { service } = setup({
        analyses: [lost],
        deals: [deal({ id: 'deal-id' })],
      });

      await service.startForAcceptedDeals(WORKSPACE_ID, ['deal-id']);
      await service.startIfDealAccepted(WORKSPACE_ID, ['lost']);

      expect(lost.cobrancaDocumentos).toBeNull();
    });

    it('should start again when the deal is recovered', async () => {
      const recovered = analysis({ id: 'recovered', status: 'DUE' });
      const { service } = setup({
        analyses: [recovered],
        deals: [deal({ id: 'deal-id' })],
      });

      await service.startIfDealAccepted(WORKSPACE_ID, ['recovered']);

      expect(recovered).toMatchObject(ACTIVE);
    });
  });

  describe('processReminders', () => {
    const NOW = new Date('2026-12-11T12:00:00.000Z');

    it('should pause without a message when the deal has no acceptance', async () => {
      const running = analysis({ id: 'running', ...ACTIVE });
      const { service, chatService } = setup({
        analyses: [running],
        deals: [deal({ id: 'deal-id', aceite: false })],
      });

      await service.processReminders(WORKSPACE_ID, NOW);

      expect(running.cobrancaDocumentos).toBeNull();
      expect(chatService.post).not.toHaveBeenCalled();
    });

    it('should pause an analysis without a deal', async () => {
      const running = analysis({
        id: 'running',
        negociacaoId: null,
        ...ACTIVE,
      });
      const { service, chatService } = setup({ analyses: [running] });

      await service.processReminders(WORKSPACE_ID, NOW);

      expect(running.cobrancaDocumentos).toBeNull();
      expect(chatService.post).not.toHaveBeenCalled();
    });

    it('should remind when the deal has the acceptance', async () => {
      const running = analysis({ id: 'running', ...ACTIVE });
      const { service, chatService } = setup({
        analyses: [running],
        deals: [deal({ id: 'deal-id' })],
      });

      await service.processReminders(WORKSPACE_ID, NOW);

      expect(chatService.post).toHaveBeenCalledWith(
        expect.objectContaining({
          targetObjectNameSingular: 'negociacao',
          targetRecordId: 'deal-id',
          text: expect.stringContaining('Documento pessoal'),
        }),
      );
      expect(running).toMatchObject({
        cobrancaDocumentos: 'COBRANDO',
        cobrancaDocumentosEnviadas: 1,
        cobrancaDocumentosUltimaEm: '2026-12-11',
      });
    });

    it('should pause without a message while the deal is lost in commercial', async () => {
      const lost = analysis({
        id: 'lost',
        status: 'PERDIDO_COMERCIAL',
        ...ACTIVE,
        cobrancaDocumentosEnviadas: 2,
      });
      const { service, chatService } = setup({
        analyses: [lost],
        deals: [deal({ id: 'deal-id' })],
      });

      await service.processReminders(WORKSPACE_ID, NOW);

      expect(lost.cobrancaDocumentos).toBeNull();
      expect(lost.cobrancaDocumentosEnviadas).toBe(2);
      expect(chatService.post).not.toHaveBeenCalled();
    });

    it('should close a decided analysis even without acceptance', async () => {
      const decided = analysis({
        id: 'decided',
        status: 'REPROVADO',
        ...ACTIVE,
      });
      const { service, chatService } = setup({
        analyses: [decided],
        deals: [deal({ id: 'deal-id', aceite: false })],
      });

      await service.processReminders(WORKSPACE_ID, NOW);

      expect(decided.cobrancaDocumentos).toBe('ENCERRADA');
      expect(chatService.post).not.toHaveBeenCalled();
    });
  });
});
