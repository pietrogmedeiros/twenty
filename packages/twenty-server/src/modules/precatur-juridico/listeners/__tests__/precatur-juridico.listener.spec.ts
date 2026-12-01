import { type PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';
import { PrecaturJuridicoListener } from 'src/modules/precatur-juridico/listeners/precatur-juridico.listener';
import { type PrecaturJuridicoPaymentService } from 'src/modules/precatur-juridico/services/precatur-juridico-payment.service';
import { type PrecaturJuridicoPostPurchaseService } from 'src/modules/precatur-juridico/services/precatur-juridico-post-purchase.service';
import { type PrecaturJuridicoService } from 'src/modules/precatur-juridico/services/precatur-juridico.service';
import { type PrecaturJuridicoPayment } from 'src/modules/precatur-juridico/types/precatur-juridico.types';

const WORKSPACE_ID = 'workspace-id';

const buildPayment = (
  overrides: Partial<PrecaturJuridicoPayment> = {},
): PrecaturJuridicoPayment => ({
  id: 'payment-id',
  name: 'Pagamento',
  tipo: null,
  status: null,
  precatorioId: null,
  negociacaoId: null,
  ...overrides,
});

const setup = ({
  filled = false,
  isMigrationModeActive = false,
}: { filled?: boolean; isMigrationModeActive?: boolean } = {}) => {
  const precaturMigrationModeService = {
    isActive: jest.fn().mockResolvedValue(isMigrationModeActive),
  };
  const paymentService = {
    fillFromDeal: jest.fn().mockResolvedValue(filled),
  };
  const postPurchaseService = {
    openForPaidPayment: jest.fn().mockResolvedValue(undefined),
  };
  const listener = new PrecaturJuridicoListener(
    precaturMigrationModeService as unknown as PrecaturMigrationModeService,
    {} as PrecaturJuridicoService,
    postPurchaseService as unknown as PrecaturJuridicoPostPurchaseService,
    paymentService as unknown as PrecaturJuridicoPaymentService,
  );

  return { listener, paymentService, postPurchaseService };
};

const created = (payment: PrecaturJuridicoPayment) =>
  ({
    workspaceId: WORKSPACE_ID,
    events: [{ properties: { after: payment } }],
  }) as unknown as Parameters<
    PrecaturJuridicoListener['handlePaymentCreatedEvent']
  >[0];

// O diff real do Twenty guarda relações pelo nome do campo ("negociacao"),
// nunca pela coluna ("negociacaoId"): o teste reproduz isso
const updated = (
  before: PrecaturJuridicoPayment,
  after: PrecaturJuridicoPayment,
  diff: Record<string, unknown>,
) =>
  ({
    workspaceId: WORKSPACE_ID,
    events: [{ properties: { before, after, diff } }],
  }) as unknown as Parameters<
    PrecaturJuridicoListener['handlePaymentUpdatedEvent']
  >[0];

const PAID = { tipo: 'PAGAMENTO_AO_CEDENTE', status: 'PAGO' };

describe('PrecaturJuridicoListener (pagamento)', () => {
  it('should open the post-purchase for a payment created already paid, even when the fill wrote something', async () => {
    const { listener, paymentService, postPurchaseService } = setup({
      filled: true,
    });

    await listener.handlePaymentCreatedEvent(
      created(buildPayment({ ...PAID, negociacaoId: 'deal-id' })),
    );

    expect(paymentService.fillFromDeal).toHaveBeenCalledWith(
      WORKSPACE_ID,
      'payment-id',
    );
    expect(postPurchaseService.openForPaidPayment).toHaveBeenCalledWith(
      WORKSPACE_ID,
      'payment-id',
    );
  });

  it('should neither fill nor open the post-purchase while migration mode is on', async () => {
    const { listener, paymentService, postPurchaseService } = setup({
      isMigrationModeActive: true,
    });

    await listener.handlePaymentCreatedEvent(
      created(buildPayment({ ...PAID, negociacaoId: 'deal-id' })),
    );

    expect(paymentService.fillFromDeal).not.toHaveBeenCalled();
    expect(postPurchaseService.openForPaidPayment).not.toHaveBeenCalled();
  });

  it('should let the post-purchase service decide after the fill completed the type', async () => {
    const { listener, postPurchaseService } = setup({ filled: true });

    await listener.handlePaymentCreatedEvent(
      created(buildPayment({ status: 'PAGO', negociacaoId: 'deal-id' })),
    );

    expect(postPurchaseService.openForPaidPayment).toHaveBeenCalledTimes(1);
  });

  it('should do nothing for an unpaid payment created without deal', async () => {
    const { listener, paymentService, postPurchaseService } = setup();

    await listener.handlePaymentCreatedEvent(created(buildPayment()));

    expect(paymentService.fillFromDeal).not.toHaveBeenCalled();
    expect(postPurchaseService.openForPaidPayment).not.toHaveBeenCalled();
  });

  it('should fill an existing payment when it gets linked to a deal', async () => {
    const { listener, paymentService, postPurchaseService } = setup();

    await listener.handlePaymentUpdatedEvent(
      updated(buildPayment(), buildPayment({ negociacaoId: 'deal-id' }), {
        negociacao: { before: { id: null }, after: { id: 'deal-id' } },
      }),
    );

    expect(paymentService.fillFromDeal).toHaveBeenCalledWith(
      WORKSPACE_ID,
      'payment-id',
    );
    expect(postPurchaseService.openForPaidPayment).not.toHaveBeenCalled();
  });

  it('should not refill a payment that already had a deal', async () => {
    const { listener, paymentService } = setup();

    await listener.handlePaymentUpdatedEvent(
      updated(
        buildPayment({ negociacaoId: 'deal-id' }),
        buildPayment({ negociacaoId: 'other-deal-id' }),
        {
          negociacao: {
            before: { id: 'deal-id' },
            after: { id: 'other-deal-id' },
          },
        },
      ),
    );

    expect(paymentService.fillFromDeal).not.toHaveBeenCalled();
  });

  it('should open the post-purchase when a paid payment gets its precatório', async () => {
    const { listener, postPurchaseService } = setup();

    await listener.handlePaymentUpdatedEvent(
      updated(
        buildPayment({ ...PAID, negociacaoId: 'deal-id' }),
        buildPayment({
          ...PAID,
          negociacaoId: 'deal-id',
          precatorioId: 'precatorio-id',
        }),
        {
          precatorio: { before: { id: null }, after: { id: 'precatorio-id' } },
        },
      ),
    );

    expect(postPurchaseService.openForPaidPayment).toHaveBeenCalledTimes(1);
  });

  it('should open the post-purchase when the payment becomes paid', async () => {
    const { listener, postPurchaseService } = setup();

    await listener.handlePaymentUpdatedEvent(
      updated(
        buildPayment({ tipo: 'PAGAMENTO_AO_CEDENTE', status: 'AGENDADO' }),
        buildPayment(PAID),
        { status: { before: 'AGENDADO', after: 'PAGO' } },
      ),
    );

    expect(postPurchaseService.openForPaidPayment).toHaveBeenCalledTimes(1);
  });

  it('should ignore other edits of a paid payment', async () => {
    const { listener, postPurchaseService } = setup();

    await listener.handlePaymentUpdatedEvent(
      updated(
        buildPayment({ ...PAID, negociacaoId: 'deal-id' }),
        buildPayment({ ...PAID, negociacaoId: 'deal-id', name: 'Novo nome' }),
        { name: { before: 'Pagamento', after: 'Novo nome' } },
      ),
    );

    expect(postPurchaseService.openForPaidPayment).not.toHaveBeenCalled();
  });
});
