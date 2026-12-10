import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { PrecaturJuridicoBankDataGateService } from 'src/modules/precatur-juridico/services/precatur-juridico-bank-data-gate.service';
import { type PrecaturJuridicoPaymentService } from 'src/modules/precatur-juridico/services/precatur-juridico-payment.service';

const AUTH = { workspace: { id: 'workspace-id' } } as WorkspaceAuthContext;

const setup = ({
  deal,
  dealsWithPayment = [],
}: {
  deal: Record<string, unknown>;
  dealsWithPayment?: string[];
}) => {
  const paymentService = {
    findDealsWithAssignorPayment: jest
      .fn()
      .mockResolvedValue(new Set(dealsWithPayment)),
  };
  const service = new PrecaturJuridicoBankDataGateService(
    {
      executeInWorkspaceContext: jest.fn((callback: () => unknown) =>
        callback(),
      ),
      getRepository: jest.fn().mockResolvedValue({
        find: jest.fn().mockResolvedValue([deal]),
      }),
    } as unknown as GlobalWorkspaceOrmManager,
    paymentService as unknown as PrecaturJuridicoPaymentService,
  );

  return { service, paymentService };
};

const change = (service: PrecaturJuridicoBankDataGateService, value: string) =>
  service.validateBankDataChange({
    authContext: AUTH,
    recordIds: ['deal-id'],
    data: { dadosBancarios: value },
  });

describe('PrecaturJuridicoBankDataGateService', () => {
  it('should let the bank data be filled for the first time, even after Fechado', async () => {
    const { service } = setup({
      deal: { id: 'deal-id', status: 'FECHADO', dadosBancarios: null },
      dealsWithPayment: ['deal-id'],
    });

    await expect(change(service, 'Banco 001')).resolves.toBeUndefined();
  });

  it('should let the bank data change while there is no payment to the assignor', async () => {
    const { service } = setup({
      deal: {
        id: 'deal-id',
        status: 'EM_NEGOCIACAO',
        dadosBancarios: 'Banco 001',
        aceite: true,
      },
    });

    await expect(change(service, 'Banco 237')).resolves.toBeUndefined();
  });

  it('should lock a filled account once the payment to the assignor exists, even out of Fechado', async () => {
    const { service } = setup({
      deal: {
        id: 'deal-id',
        status: 'EM_NEGOCIACAO',
        dadosBancarios: 'Banco 001',
      },
      dealsWithPayment: ['deal-id'],
    });

    await expect(change(service, 'Banco 237')).rejects.toThrow(
      'bank data is locked',
    );
  });

  it('should accept saving the same account again', async () => {
    const { service, paymentService } = setup({
      deal: { id: 'deal-id', status: 'FECHADO', dadosBancarios: 'Banco 001' },
      dealsWithPayment: ['deal-id'],
    });

    await expect(change(service, ' Banco 001 ')).resolves.toBeUndefined();
    expect(paymentService.findDealsWithAssignorPayment).not.toHaveBeenCalled();
  });
});
