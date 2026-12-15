import { PRECATUR_SHARED_FIELD_PAIRS } from 'src/modules/precatur-shared-fields/constants/precatur-shared-fields.constants';
import {
  getPrecaturSharedFieldAnalysisSyncRequests,
  getPrecaturSharedFieldDealSyncRequests,
} from 'src/modules/precatur-shared-fields/utils/get-precatur-shared-field-sync-requests.util';

const pairs = PRECATUR_SHARED_FIELD_PAIRS;

describe('getPrecaturSharedFieldDealSyncRequests', () => {
  it('should ask to copy the changed shared fields to the analysis, with the value of the event', () => {
    expect(
      getPrecaturSharedFieldDealSyncRequests({
        action: 'updated',
        pairs,
        events: [
          {
            workspaceMemberId: 'closer',
            properties: {
              before: { id: 'deal-1', tags: null, name: 'A' },
              after: { id: 'deal-1', tags: ['ESTADUAL'], name: 'B' },
              diff: { tags: {}, name: {} },
            },
          },
        ],
      }),
    ).toEqual([
      {
        dealId: 'deal-1',
        mode: 'dealToAnalysis',
        actorMemberId: 'closer',
        changedFieldNames: new Set(['tags']),
        sourceValues: { tags: ['ESTADUAL'] },
      },
    ]);
  });

  it('should find the change by comparing before and after when the diff misses it', () => {
    const [request] = getPrecaturSharedFieldDealSyncRequests({
      action: 'updated',
      pairs,
      events: [
        {
          properties: {
            before: {
              id: 'deal-1',
              analiseHonorariosValor: { amountMicros: 1 },
            },
            after: {
              id: 'deal-1',
              analiseHonorariosValor: { amountMicros: 2 },
            },
            diff: {},
          },
        },
      ],
    });

    expect(request.changedFieldNames).toEqual(
      new Set(['analiseHonorariosValor']),
    );
    expect(request.sourceValues).toEqual({
      analiseHonorariosValor: { amountMicros: 2 },
    });
  });

  it('should ignore other fields and other actions', () => {
    expect(
      getPrecaturSharedFieldDealSyncRequests({
        action: 'updated',
        pairs,
        events: [
          {
            properties: {
              before: { id: 'deal-1', name: 'A' },
              after: { id: 'deal-1', name: 'B' },
              diff: { name: {} },
            },
          },
        ],
      }),
    ).toEqual([]);
    expect(
      getPrecaturSharedFieldDealSyncRequests({
        action: 'created',
        pairs,
        events: [
          { properties: { after: { id: 'deal-1', tags: ['FEDERAL'] } } },
        ],
      }),
    ).toEqual([]);
  });
});

describe('getPrecaturSharedFieldAnalysisSyncRequests', () => {
  const event = (after: Record<string, unknown>) => ({
    workspaceMemberId: 'lawyer',
    properties: { after },
  });

  it('should prefer the analysis only when it is created (it comes from the calculator)', () => {
    expect(
      getPrecaturSharedFieldAnalysisSyncRequests({
        action: 'created',
        pairs,
        events: [event({ id: 'an-1', negociacaoId: 'deal-1' })],
      }),
    ).toEqual([
      {
        dealId: 'deal-1',
        mode: 'preferAnalysis',
        actorMemberId: 'lawyer',
        analysisId: 'an-1',
      },
    ]);
  });

  it('should prefer the deal when the analysis is restored', () => {
    expect(
      getPrecaturSharedFieldAnalysisSyncRequests({
        action: 'restored',
        pairs,
        events: [event({ id: 'an-1', negociacaoId: 'deal-1' })],
      }),
    ).toEqual([
      {
        dealId: 'deal-1',
        mode: 'preferDeal',
        actorMemberId: 'lawyer',
        analysisId: 'an-1',
      },
    ]);
  });

  it('should skip an analysis without a deal', () => {
    expect(
      getPrecaturSharedFieldAnalysisSyncRequests({
        action: 'created',
        pairs,
        events: [event({ id: 'an-1', negociacaoId: null })],
      }),
    ).toEqual([]);
  });

  it('should copy the changed fields of the analysis to the deal', () => {
    expect(
      getPrecaturSharedFieldAnalysisSyncRequests({
        action: 'updated',
        pairs,
        events: [
          {
            workspaceMemberId: 'lawyer',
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
        ],
      }),
    ).toEqual([
      {
        dealId: 'deal-1',
        mode: 'analysisToDeal',
        actorMemberId: 'lawyer',
        analysisId: 'an-1',
        changedFieldNames: new Set(['esfera']),
        sourceValues: { esfera: ['FEDERAL'] },
      },
    ]);
  });

  it('should prefer the deal on both sides when the analysis is linked or adopted by another deal', () => {
    expect(
      getPrecaturSharedFieldAnalysisSyncRequests({
        action: 'updated',
        pairs,
        events: [
          {
            properties: {
              before: { id: 'an-1', negociacaoId: 'deal-old' },
              after: { id: 'an-1', negociacaoId: 'deal-new' },
            },
          },
          {
            properties: {
              // Análise solta adotada por um negócio
              before: { id: 'an-2', negociacaoId: null },
              after: { id: 'an-2', negociacaoId: 'deal-3' },
            },
          },
        ],
      }),
    ).toEqual([
      { dealId: 'deal-old', mode: 'preferDeal', actorMemberId: undefined },
      {
        dealId: 'deal-new',
        mode: 'preferDeal',
        actorMemberId: undefined,
        analysisId: 'an-1',
      },
      {
        dealId: 'deal-3',
        mode: 'preferDeal',
        actorMemberId: undefined,
        analysisId: 'an-2',
      },
    ]);
  });

  it('should reconcile the deal preferring it when the analysis is removed', () => {
    for (const action of ['deleted', 'destroyed'] as const) {
      expect(
        getPrecaturSharedFieldAnalysisSyncRequests({
          action,
          pairs,
          events: [
            { properties: { before: { id: 'an-1', negociacaoId: 'deal-1' } } },
          ],
        }),
      ).toEqual([
        { dealId: 'deal-1', mode: 'preferDeal', actorMemberId: undefined },
      ]);
    }
  });

  it('should ignore updates of other analysis fields', () => {
    expect(
      getPrecaturSharedFieldAnalysisSyncRequests({
        action: 'updated',
        pairs,
        events: [
          {
            properties: {
              before: { id: 'an-1', negociacaoId: 'deal-1', status: 'DUE' },
              after: { id: 'an-1', negociacaoId: 'deal-1', status: 'APROVADO' },
              diff: { status: {} },
            },
          },
        ],
      }),
    ).toEqual([]);
  });
});
