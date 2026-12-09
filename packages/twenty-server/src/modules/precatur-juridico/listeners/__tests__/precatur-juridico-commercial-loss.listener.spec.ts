import { PrecaturJuridicoListener } from 'src/modules/precatur-juridico/listeners/precatur-juridico.listener';
import { type PrecaturJuridicoCommercialLossService } from 'src/modules/precatur-juridico/services/precatur-juridico-commercial-loss.service';
import { type PrecaturJuridicoPaymentService } from 'src/modules/precatur-juridico/services/precatur-juridico-payment.service';
import { type PrecaturJuridicoPostPurchaseService } from 'src/modules/precatur-juridico/services/precatur-juridico-post-purchase.service';
import { type PrecaturJuridicoService } from 'src/modules/precatur-juridico/services/precatur-juridico.service';
import {
  type PrecaturJuridicoAnalysis,
  type PrecaturJuridicoDeal,
} from 'src/modules/precatur-juridico/types/precatur-juridico.types';
import { type PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

const WORKSPACE_ID = 'workspace-id';
const MEMBER_ID = 'member-id';

const setup = () => {
  const calls: string[] = [];
  const juridicoService = {
    mirrorDealToJuridico: jest.fn(async () => {
      calls.push('mirror');
    }),
    syncDecisionToDeal: jest.fn().mockResolvedValue(undefined),
    syncLawyerToDeal: jest.fn().mockResolvedValue(undefined),
    startDueOnProposalAccepted: jest.fn().mockResolvedValue(undefined),
  };
  const commercialLossService = {
    parkAnalysisOnDealLost: jest.fn().mockResolvedValue(undefined),
    restoreAnalysisOnDealRecovered: jest.fn(async () => {
      calls.push('restore');
    }),
  };
  const listener = new PrecaturJuridicoListener(
    {
      isActive: jest.fn().mockResolvedValue(false),
    } as unknown as PrecaturMigrationModeService,
    juridicoService as unknown as PrecaturJuridicoService,
    {} as PrecaturJuridicoPostPurchaseService,
    {} as PrecaturJuridicoPaymentService,
    commercialLossService as unknown as PrecaturJuridicoCommercialLossService,
  );

  return { listener, juridicoService, commercialLossService, calls };
};

const deal = (status: string): PrecaturJuridicoDeal => ({
  id: 'deal-id',
  name: 'Negócio',
  status,
  precatorioId: null,
  decisaoJuridica: 'APROVADO',
});

const dealMoved = (from: string, to: string) =>
  ({
    workspaceId: WORKSPACE_ID,
    events: [
      {
        workspaceMemberId: MEMBER_ID,
        properties: {
          before: deal(from),
          after: deal(to),
          diff: { status: { before: from, after: to } },
        },
      },
    ],
  }) as unknown as Parameters<
    PrecaturJuridicoListener['handleDealUpdatedEvent']
  >[0];

const analysis = (status: string): PrecaturJuridicoAnalysis => ({
  id: 'analysis-id',
  name: 'Análise',
  status,
  precatorioId: null,
  negociacaoId: 'deal-id',
  createdAt: '2026-12-09T00:00:00.000Z',
});

const analysisMoved = (from: string, to: string) =>
  ({
    workspaceId: WORKSPACE_ID,
    events: [
      {
        workspaceMemberId: MEMBER_ID,
        properties: {
          before: analysis(from),
          after: analysis(to),
          diff: { status: { before: from, after: to } },
        },
      },
    ],
  }) as unknown as Parameters<
    PrecaturJuridicoListener['handleAnalysisUpdatedEvent']
  >[0];

describe('PrecaturJuridicoListener (perdido no comercial)', () => {
  it('should park the analysis when the deal goes to Perdido', async () => {
    const { listener, commercialLossService } = setup();

    await listener.handleDealUpdatedEvent(
      dealMoved('EM_NEGOCIACAO', 'PERDIDO'),
    );

    expect(commercialLossService.parkAnalysisOnDealLost).toHaveBeenCalledWith(
      WORKSPACE_ID,
      'deal-id',
      MEMBER_ID,
    );
    expect(
      commercialLossService.restoreAnalysisOnDealRecovered,
    ).not.toHaveBeenCalled();
  });

  it('should restore the analysis before mirroring when the deal comes back to Jurídico', async () => {
    const { listener, commercialLossService, calls } = setup();

    await listener.handleDealUpdatedEvent(
      dealMoved('PERDIDO', 'JURIDICO_NO_PIPELINE'),
    );

    expect(
      commercialLossService.restoreAnalysisOnDealRecovered,
    ).toHaveBeenCalledWith(WORKSPACE_ID, 'deal-id', MEMBER_ID);
    expect(calls).toEqual(['restore', 'mirror']);
  });

  it('should restore the analysis when the deal is recovered to any stage', async () => {
    const { listener, commercialLossService, juridicoService } = setup();

    await listener.handleDealUpdatedEvent(
      dealMoved('PERDIDO', 'EM_NEGOCIACAO'),
    );

    expect(
      commercialLossService.restoreAnalysisOnDealRecovered,
    ).toHaveBeenCalledTimes(1);
    expect(juridicoService.mirrorDealToJuridico).not.toHaveBeenCalled();
  });

  it('should not touch the analysis for other stage moves', async () => {
    const { listener, commercialLossService } = setup();

    await listener.handleDealUpdatedEvent(
      dealMoved('QUALIFICACAO', 'EM_NEGOCIACAO'),
    );

    expect(commercialLossService.parkAnalysisOnDealLost).not.toHaveBeenCalled();
    expect(
      commercialLossService.restoreAnalysisOnDealRecovered,
    ).not.toHaveBeenCalled();
  });

  it('should keep the deal decision when the analysis is parked', async () => {
    const { listener, juridicoService } = setup();

    await listener.handleAnalysisUpdatedEvent(
      analysisMoved('APROVADO', 'PERDIDO_COMERCIAL'),
    );

    expect(juridicoService.syncDecisionToDeal).not.toHaveBeenCalled();
  });

  it('should not notify the decision again when the analysis is restored', async () => {
    const { listener, juridicoService } = setup();

    await listener.handleAnalysisUpdatedEvent(
      analysisMoved('PERDIDO_COMERCIAL', 'APROVADO'),
    );

    expect(juridicoService.syncDecisionToDeal).not.toHaveBeenCalled();
  });

  it('should still apply a rejection made from Perdido no comercial', async () => {
    const { listener, juridicoService } = setup();

    await listener.handleAnalysisUpdatedEvent(
      analysisMoved('PERDIDO_COMERCIAL', 'REPROVADO'),
    );

    expect(juridicoService.syncDecisionToDeal).toHaveBeenCalledTimes(1);
  });
});
