import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { PrecaturJuridicoPaymentService } from 'src/modules/precatur-juridico/services/precatur-juridico-payment.service';
import {
  type PrecaturJuridicoDeal,
  type PrecaturJuridicoPayment,
} from 'src/modules/precatur-juridico/types/precatur-juridico.types';

const WORKSPACE_ID = 'workspace-id';

const NEW_PAYMENT: PrecaturJuridicoPayment = {
  id: 'payment-id',
  name: 'Pagamento Maria',
  tipo: null,
  status: null,
  precatorioId: null,
  negociacaoId: 'deal-id',
  valor: { amountMicros: null, currencyCode: 'BRL' },
  dadosBancariosCedente: null,
};

const DEAL: PrecaturJuridicoDeal = {
  id: 'deal-id',
  name: 'Maria Exemplo',
  status: 'FECHADO',
  precatorioId: 'precatorio-id',
  decisaoJuridica: 'APROVADO',
  valorAquisicaoReal: { amountMicros: 58_000_000_000, currencyCode: 'BRL' },
  valorOfertado: { amountMicros: 60_000_000_000, currencyCode: 'BRL' },
  dadosBancarios: 'Banco 001, ag. 1234, cc 5678-9',
};

const setup = ({
  payment = NEW_PAYMENT,
  deal = DEAL,
}: {
  payment?: PrecaturJuridicoPayment | null;
  deal?: PrecaturJuridicoDeal | null;
} = {}) => {
  const repositories = {
    pagamento: {
      findOne: jest.fn().mockResolvedValue(payment),
      update: jest.fn().mockResolvedValue(undefined),
      save: jest.fn().mockResolvedValue({ id: 'new-payment-id' }),
      find: jest.fn().mockResolvedValue([]),
    },
    negociacao: { findOne: jest.fn().mockResolvedValue(deal) },
  };

  const globalWorkspaceOrmManager = {
    executeInWorkspaceContext: jest.fn((callback: () => unknown) => callback()),
    getRepository: jest.fn(
      (_workspaceId: string, objectName: keyof typeof repositories) =>
        Promise.resolve(repositories[objectName]),
    ),
  } as unknown as GlobalWorkspaceOrmManager;

  return {
    service: new PrecaturJuridicoPaymentService(globalWorkspaceOrmManager),
    repositories,
  };
};

describe('PrecaturJuridicoPaymentService', () => {
  it('should fill the empty fields of a payment created from the deal', async () => {
    const { service, repositories } = setup();

    await expect(
      service.fillFromDeal(WORKSPACE_ID, NEW_PAYMENT.id),
    ).resolves.toBe(true);

    expect(repositories.pagamento.update).toHaveBeenCalledWith(
      { id: 'payment-id' },
      {
        precatorioId: 'precatorio-id',
        tipo: 'PAGAMENTO_AO_CEDENTE',
        status: 'PREVISTO',
        valor: { amountMicros: 58_000_000_000, currencyCode: 'BRL' },
        dadosBancariosCedente: 'Banco 001, ag. 1234, cc 5678-9',
      },
    );
  });

  it('should fall back to the offered value and name the payment when empty', async () => {
    const { service, repositories } = setup({
      payment: { ...NEW_PAYMENT, name: '' },
      deal: { ...DEAL, valorAquisicaoReal: null },
    });

    await service.fillFromDeal(WORKSPACE_ID, NEW_PAYMENT.id);

    expect(repositories.pagamento.update).toHaveBeenCalledWith(
      { id: 'payment-id' },
      expect.objectContaining({
        valor: { amountMicros: 60_000_000_000, currencyCode: 'BRL' },
        name: 'Pagamento ao cedente — Maria Exemplo',
      }),
    );
  });

  it('should never overwrite what the user already typed', async () => {
    const { service, repositories } = setup({
      payment: {
        ...NEW_PAYMENT,
        tipo: 'RECEBIMENTO_DO_ENTE',
        status: 'PAGO',
        precatorioId: 'other-precatorio',
        valor: { amountMicros: 1_000_000, currencyCode: 'BRL' },
        dadosBancariosCedente: 'PIX 123',
      },
    });

    await expect(
      service.fillFromDeal(WORKSPACE_ID, NEW_PAYMENT.id),
    ).resolves.toBe(false);

    expect(repositories.pagamento.update).not.toHaveBeenCalled();
  });

  it('should do nothing for a payment without deal', async () => {
    const { service, repositories } = setup({
      payment: { ...NEW_PAYMENT, negociacaoId: null },
    });

    await expect(
      service.fillFromDeal(WORKSPACE_ID, NEW_PAYMENT.id),
    ).resolves.toBe(false);

    expect(repositories.negociacao.findOne).not.toHaveBeenCalled();
    expect(repositories.pagamento.update).not.toHaveBeenCalled();
  });

  it('should pay the Valor Cedente when the deal has it', async () => {
    const { service, repositories } = setup({
      deal: {
        ...DEAL,
        valorCedente: { amountMicros: 45_000_000_000, currencyCode: 'BRL' },
      },
    });

    await service.fillFromDeal(WORKSPACE_ID, NEW_PAYMENT.id);

    expect(repositories.pagamento.update).toHaveBeenCalledWith(
      { id: 'payment-id' },
      expect.objectContaining({
        valor: { amountMicros: 45_000_000_000, currencyCode: 'BRL' },
      }),
    );
  });

  describe('openForClosedDeal', () => {
    it('should open one payment to the assignor, Previsto (the creation event fills the rest)', async () => {
      const { service, repositories } = setup();
      repositories.pagamento.findOne.mockResolvedValueOnce(null);

      await expect(
        service.openForClosedDeal(WORKSPACE_ID, DEAL.id),
      ).resolves.toBe('new-payment-id');

      expect(repositories.pagamento.findOne).toHaveBeenCalledWith({
        where: { negociacaoId: DEAL.id, tipo: 'PAGAMENTO_AO_CEDENTE' },
      });
      // Objeto custom: o insert sem autor é recusado pelo banco
      expect(repositories.pagamento.save).toHaveBeenCalledWith({
        createdBy: expect.objectContaining({
          source: 'SYSTEM',
          name: 'Sistema',
        }),
        updatedBy: expect.objectContaining({
          source: 'SYSTEM',
          name: 'Sistema',
        }),
        negociacaoId: DEAL.id,
        tipo: 'PAGAMENTO_AO_CEDENTE',
        status: 'PREVISTO',
      });
      // Sem preencher aqui: o evento de criação chama o fillFromDeal (uma vez)
      expect(repositories.pagamento.update).not.toHaveBeenCalled();
    });

    it('should not open a second payment when the deal is closed again', async () => {
      const { service, repositories } = setup();
      repositories.pagamento.findOne.mockResolvedValue({
        ...NEW_PAYMENT,
        tipo: 'PAGAMENTO_AO_CEDENTE',
      });

      await expect(
        service.openForClosedDeal(WORKSPACE_ID, DEAL.id),
      ).resolves.toBeNull();

      expect(repositories.pagamento.save).not.toHaveBeenCalled();
    });
  });

  describe('bank data', () => {
    it('should complete the empty assignor payments of the deal', async () => {
      const { service, repositories } = setup();
      repositories.pagamento.find.mockResolvedValue([
        { ...NEW_PAYMENT, tipo: 'PAGAMENTO_AO_CEDENTE' },
      ]);

      await service.fillDealPayments(WORKSPACE_ID, DEAL.id);

      expect(repositories.pagamento.update).toHaveBeenCalledWith(
        { id: 'payment-id' },
        expect.objectContaining({
          dadosBancariosCedente: 'Banco 001, ag. 1234, cc 5678-9',
        }),
      );
    });

    it('should list only the deals that already have a payment to the assignor', async () => {
      const { service, repositories } = setup();
      repositories.pagamento.find.mockResolvedValue([
        { ...NEW_PAYMENT, negociacaoId: 'deal-a' },
      ]);

      await expect(
        service.findDealsWithAssignorPayment(WORKSPACE_ID, [
          'deal-a',
          'deal-b',
        ]),
      ).resolves.toEqual(new Set(['deal-a']));
    });
  });
});
