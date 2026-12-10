import { type PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';
import { PrecaturJuridicoListener } from 'src/modules/precatur-juridico/listeners/precatur-juridico.listener';
import { type PrecaturJuridicoCommercialLossService } from 'src/modules/precatur-juridico/services/precatur-juridico-commercial-loss.service';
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
    {} as PrecaturJuridicoCommercialLossService,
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

describe('PrecaturJuridicoListener — author of the automation', () => {
  const setupJuridico = () => {
    const juridicoService = {
      syncDecisionToDeal: jest.fn().mockResolvedValue(undefined),
      syncLawyerToDeal: jest.fn().mockResolvedValue(undefined),
      mirrorDealToJuridico: jest.fn().mockResolvedValue(undefined),
      startDueWhenReady: jest.fn().mockResolvedValue(undefined),
    };
    const paymentService = {
      openForClosedDeal: jest.fn().mockResolvedValue('payment-id'),
      fillDealPayments: jest.fn().mockResolvedValue(undefined),
    };
    const listener = new PrecaturJuridicoListener(
      {
        isActive: jest.fn().mockResolvedValue(false),
      } as unknown as PrecaturMigrationModeService,
      juridicoService as unknown as PrecaturJuridicoService,
      {} as PrecaturJuridicoPostPurchaseService,
      paymentService as unknown as PrecaturJuridicoPaymentService,
      {
        parkAnalysisOnDealLost: jest.fn().mockResolvedValue(undefined),
        restoreAnalysisOnDealRecovered: jest.fn().mockResolvedValue(undefined),
      } as unknown as PrecaturJuridicoCommercialLossService,
    );

    return { listener, juridicoService, paymentService };
  };

  it('should pass who rejected the analysis and the reason to the deal', async () => {
    const { listener, juridicoService } = setupJuridico();
    const before = {
      id: 'analysis-id',
      negociacaoId: 'deal-id',
      status: 'PRE_ANALISE_AUTOMATICA',
      advogadoResponsavelId: 'lawyer-id',
    };
    const after = {
      ...before,
      status: 'REPROVADO',
      motivoReprovacao: 'BLOQUEIO_PENHORA',
      detalheReprovacao: 'bloqueio do precatório',
    };

    await listener.handleAnalysisUpdatedEvent({
      workspaceId: WORKSPACE_ID,
      events: [
        {
          workspaceMemberId: 'vitoria-id',
          properties: {
            before,
            after,
            diff: { status: { before: before.status, after: after.status } },
          },
        },
      ],
    } as unknown as Parameters<
      PrecaturJuridicoListener['handleAnalysisUpdatedEvent']
    >[0]);

    expect(juridicoService.syncDecisionToDeal).toHaveBeenCalledWith(
      WORKSPACE_ID,
      'deal-id',
      'REPROVADO',
      'analysis-id',
      'PRE_ANALISE_AUTOMATICA',
      {
        actorMemberId: 'vitoria-id',
        rejectionReason: 'BLOQUEIO_PENHORA',
        rejectionDetail: 'bloqueio do precatório',
      },
    );
    expect(juridicoService.syncLawyerToDeal).not.toHaveBeenCalled();
  });

  it('should pass who moved the deal to Jurídico', async () => {
    const { listener, juridicoService } = setupJuridico();

    await listener.handleDealUpdatedEvent({
      workspaceId: WORKSPACE_ID,
      events: [
        {
          workspaceMemberId: 'closer-id',
          properties: {
            before: { id: 'deal-id', status: 'QUALIFICACAO' },
            after: { id: 'deal-id', status: 'JURIDICO_NO_PIPELINE' },
            diff: {
              status: {
                before: 'QUALIFICACAO',
                after: 'JURIDICO_NO_PIPELINE',
              },
            },
          },
        },
      ],
    } as unknown as Parameters<
      PrecaturJuridicoListener['handleDealUpdatedEvent']
    >[0]);

    expect(juridicoService.mirrorDealToJuridico).toHaveBeenCalledWith(
      WORKSPACE_ID,
      'deal-id',
      'closer-id',
    );
  });
  const dealUpdated = (
    before: Record<string, unknown>,
    after: Record<string, unknown>,
    diff: Record<string, unknown>,
  ) =>
    ({
      workspaceId: WORKSPACE_ID,
      events: [
        { workspaceMemberId: 'closer-id', properties: { before, after, diff } },
      ],
    }) as unknown as Parameters<
      PrecaturJuridicoListener['handleDealUpdatedEvent']
    >[0];

  it('should check the Due (and say what is missing) when the acceptance is marked', async () => {
    const { listener, juridicoService } = setupJuridico();

    await listener.handleDealUpdatedEvent(
      dealUpdated(
        { id: 'deal-id', status: 'EM_NEGOCIACAO', aceite: false },
        { id: 'deal-id', status: 'EM_NEGOCIACAO', aceite: true },
        { aceite: { before: false, after: true } },
      ),
    );

    expect(juridicoService.startDueWhenReady).toHaveBeenCalledWith(
      WORKSPACE_ID,
      { dealIds: ['deal-id'] },
      { actorMemberId: 'closer-id', notifyMissing: true },
    );
  });

  it('should open the payment to the assignor when the deal is closed', async () => {
    const { listener, paymentService } = setupJuridico();

    await listener.handleDealUpdatedEvent(
      dealUpdated(
        { id: 'deal-id', status: 'EM_NEGOCIACAO' },
        { id: 'deal-id', status: 'FECHADO' },
        { status: { before: 'EM_NEGOCIACAO', after: 'FECHADO' } },
      ),
    );

    expect(paymentService.openForClosedDeal).toHaveBeenCalledWith(
      WORKSPACE_ID,
      'deal-id',
    );
  });

  it('should check the Due when the pre-analysis is finished', async () => {
    const { listener, juridicoService } = setupJuridico();
    const before = {
      id: 'analysis-id',
      negociacaoId: 'deal-id',
      status: 'PRE_ANALISE_AUTOMATICA',
    };

    await listener.handleAnalysisUpdatedEvent({
      workspaceId: WORKSPACE_ID,
      events: [
        {
          workspaceMemberId: 'lawyer-id',
          properties: {
            before,
            after: { ...before, status: 'PRE_ANALISE_FINALIZADA' },
            diff: { status: {} },
          },
        },
      ],
    } as unknown as Parameters<
      PrecaturJuridicoListener['handleAnalysisUpdatedEvent']
    >[0]);

    expect(juridicoService.startDueWhenReady).toHaveBeenCalledWith(
      WORKSPACE_ID,
      { analysisIds: ['analysis-id'] },
      { actorMemberId: 'lawyer-id' },
    );
  });

  it('should check the Due for every typed document attached, wherever it is attached', async () => {
    const { listener, juridicoService } = setupJuridico();

    await listener.handleAttachmentCreatedEvent({
      workspaceId: WORKSPACE_ID,
      events: [
        {
          workspaceMemberId: 'closer-id',
          properties: {
            after: {
              id: 'a1',
              tipoDocumento: 'COMPROVANTE_RESIDENCIA',
              targetPrecatorioId: 'precatorio-id',
            },
          },
        },
        {
          workspaceMemberId: 'closer-id',
          properties: {
            after: {
              id: 'a2',
              tipoDocumento: 'DOCUMENTO_PESSOAL',
              targetNegociacaoId: 'deal-id',
            },
          },
        },
        // Sem tipo: não conta para regra nenhuma
        { properties: { after: { id: 'a3', targetPrecatorioId: 'p2' } } },
      ],
    } as unknown as Parameters<
      PrecaturJuridicoListener['handleAttachmentCreatedEvent']
    >[0]);

    expect(juridicoService.startDueWhenReady).toHaveBeenCalledTimes(1);
    expect(juridicoService.startDueWhenReady).toHaveBeenCalledWith(
      WORKSPACE_ID,
      {
        precatorioIds: ['precatorio-id'],
        dealIds: ['deal-id'],
        analysisIds: [],
      },
      { actorMemberId: 'closer-id' },
    );
  });

  it('should ignore an attachment edit that does not change type or place', async () => {
    const { listener, juridicoService } = setupJuridico();
    const attachment = {
      id: 'a1',
      name: 'rg.pdf',
      tipoDocumento: 'DOCUMENTO_PESSOAL',
      targetPrecatorioId: 'precatorio-id',
    };

    await listener.handleAttachmentUpdatedEvent({
      workspaceId: WORKSPACE_ID,
      events: [
        {
          properties: {
            before: attachment,
            after: { ...attachment, name: 'rg-frente.pdf' },
          },
        },
      ],
    } as unknown as Parameters<
      PrecaturJuridicoListener['handleAttachmentUpdatedEvent']
    >[0]);

    expect(juridicoService.startDueWhenReady).not.toHaveBeenCalled();
  });

  it('should check the Due when an attachment changes type or place', async () => {
    const { listener, juridicoService } = setupJuridico();
    const attachment = {
      id: 'a1',
      tipoDocumento: 'OUTRO',
      targetNegociacaoId: 'deal-id',
    };

    await listener.handleAttachmentUpdatedEvent({
      workspaceId: WORKSPACE_ID,
      events: [
        {
          workspaceMemberId: 'closer-id',
          properties: {
            before: attachment,
            after: { ...attachment, tipoDocumento: 'COMPROVANTE_RESIDENCIA' },
          },
        },
        {
          properties: {
            before: { ...attachment, id: 'a2', targetNegociacaoId: null },
            after: {
              ...attachment,
              id: 'a2',
              targetNegociacaoId: null,
              targetPrecatorioId: 'precatorio-id',
            },
          },
        },
      ],
    } as unknown as Parameters<
      PrecaturJuridicoListener['handleAttachmentUpdatedEvent']
    >[0]);

    expect(juridicoService.startDueWhenReady).toHaveBeenCalledWith(
      WORKSPACE_ID,
      {
        precatorioIds: ['precatorio-id'],
        dealIds: ['deal-id'],
        analysisIds: [],
      },
      { actorMemberId: 'closer-id' },
    );
  });

  it('should check the Due again when the deal is recovered from Perdido', async () => {
    const { listener, juridicoService } = setupJuridico();

    await listener.handleDealUpdatedEvent(
      dealUpdated(
        { id: 'deal-id', status: 'PERDIDO', aceite: true },
        { id: 'deal-id', status: 'EM_NEGOCIACAO', aceite: true },
        { status: { before: 'PERDIDO', after: 'EM_NEGOCIACAO' } },
      ),
    );

    expect(juridicoService.startDueWhenReady).toHaveBeenCalledWith(
      WORKSPACE_ID,
      { dealIds: ['deal-id'] },
      { actorMemberId: 'closer-id' },
    );
  });

  it('should check the Due when an accepted deal changes a field the rule may require', async () => {
    const { listener, juridicoService } = setupJuridico();

    await listener.handleDealUpdatedEvent(
      dealUpdated(
        { id: 'deal-id', status: 'EM_NEGOCIACAO', aceite: true },
        { id: 'deal-id', status: 'EM_NEGOCIACAO', aceite: true },
        { estadoCivil: { before: null, after: 'CASADO' } },
      ),
    );

    expect(juridicoService.startDueWhenReady).toHaveBeenCalledWith(
      WORKSPACE_ID,
      { dealIds: ['deal-id'] },
      { actorMemberId: 'closer-id' },
    );
  });

  it('should not re-check the Due for changes the automations themselves write', async () => {
    const { listener, juridicoService } = setupJuridico();

    await listener.handleDealUpdatedEvent(
      dealUpdated(
        { id: 'deal-id', status: 'EM_NEGOCIACAO', aceite: true },
        { id: 'deal-id', status: 'EM_NEGOCIACAO', aceite: true },
        { decisaoJuridica: {}, advogadoJuridico: {}, followUpStatus: {} },
      ),
    );

    expect(juridicoService.startDueWhenReady).not.toHaveBeenCalled();
  });

  it('should complete the assignor payment when the bank data is filled', async () => {
    const { listener, paymentService } = setupJuridico();

    await listener.handleDealUpdatedEvent(
      dealUpdated(
        { id: 'deal-id', status: 'FECHADO', dadosBancarios: null },
        { id: 'deal-id', status: 'FECHADO', dadosBancarios: 'Banco 001' },
        { dadosBancarios: { before: null, after: 'Banco 001' } },
      ),
    );

    expect(paymentService.fillDealPayments).toHaveBeenCalledWith(
      WORKSPACE_ID,
      'deal-id',
    );
  });
});
