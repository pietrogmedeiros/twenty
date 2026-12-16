import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { PRECATUR_PAYMENT_MIRROR_FIELDS } from 'src/modules/precatur-payment-mirror/constants/precatur-payment-mirror.constants';
import { PrecaturPaymentMirrorGateService } from 'src/modules/precatur-payment-mirror/services/precatur-payment-mirror-gate.service';
import { type PrecaturPaymentMirrorService } from 'src/modules/precatur-payment-mirror/services/precatur-payment-mirror.service';

const USER = {
  type: 'user',
  workspace: { id: 'workspace-id' },
} as unknown as WorkspaceAuthContext;

const setup = ({
  mirrorActive,
  payments = [],
  deals = [],
}: {
  mirrorActive: boolean;
  payments?: Record<string, unknown>[];
  deals?: Record<string, unknown>[];
}) => {
  const repositories: Record<string, { find: jest.Mock }> = {
    pagamento: { find: jest.fn().mockResolvedValue(payments) },
    negociacao: { find: jest.fn().mockResolvedValue(deals) },
  };
  const ormManager = {
    executeInWorkspaceContext: jest.fn((callback: () => unknown) => callback()),
    getRepository: jest.fn((_workspaceId: string, objectName: string) =>
      Promise.resolve(repositories[objectName]),
    ),
  } as unknown as GlobalWorkspaceOrmManager;
  const mirrorService = {
    getAvailableMirrorFields: jest
      .fn()
      .mockResolvedValue(
        mirrorActive ? [...PRECATUR_PAYMENT_MIRROR_FIELDS] : [],
      ),
  } as unknown as PrecaturPaymentMirrorService;

  return new PrecaturPaymentMirrorGateService(ormManager, mirrorService);
};

const PAID = {
  id: 'payment-id',
  negociacaoId: 'deal-id',
  tipo: 'PAGAMENTO_AO_CEDENTE',
  status: 'PAGO',
};

describe('PrecaturPaymentMirrorGateService', () => {
  it('should lock nothing while the mirror is off (fields missing)', async () => {
    const gate = setup({ mirrorActive: false, payments: [PAID] });

    await expect(
      gate.validateUpdate(USER, ['payment-id'], { cessionario: 'X' }),
    ).resolves.toBeUndefined();
    await expect(
      gate.validateDealUpdate(USER, ['deal-id'], { dadosBancarios: 'X' }),
    ).resolves.toBeUndefined();
    await expect(
      gate.validateCreate(USER, [{ negociacaoId: 'deal-id', valor: {} }]),
    ).resolves.toBeUndefined();
  });

  it('should lock a change on a deal with a paid payment, not the same value', async () => {
    const gate = setup({
      mirrorActive: true,
      payments: [PAID],
      deals: [{ id: 'deal-id', dadosBancarios: 'PIX 1' }],
    });

    await expect(
      gate.validateDealUpdate(USER, ['deal-id'], { dadosBancarios: 'PIX 1' }),
    ).resolves.toBeUndefined();
    await expect(
      gate.validateDealUpdate(USER, ['deal-id'], { dadosBancarios: 'PIX 2' }),
    ).rejects.toThrow('locked');
  });

  it('should let a deal without paid payment change', async () => {
    const gate = setup({
      mirrorActive: true,
      payments: [{ ...PAID, status: 'PREVISTO' }],
      deals: [{ id: 'deal-id', dadosBancarios: 'PIX 1' }],
    });

    await expect(
      gate.validateDealUpdate(USER, ['deal-id'], { dadosBancarios: 'PIX 2' }),
    ).resolves.toBeUndefined();
  });
});
