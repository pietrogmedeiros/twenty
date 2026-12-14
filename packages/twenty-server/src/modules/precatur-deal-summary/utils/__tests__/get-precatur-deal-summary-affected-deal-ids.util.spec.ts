import { getPrecaturDealSummaryAffectedDealIds } from 'src/modules/precatur-deal-summary/utils/get-precatur-deal-summary-affected-deal-ids.util';

describe('getPrecaturDealSummaryAffectedDealIds', () => {
  it('should recompute the deal when a mirrored field changes', () => {
    expect(
      getPrecaturDealSummaryAffectedDealIds([
        {
          workspaceMemberId: 'lawyer',
          properties: {
            before: { negociacaoId: 'deal-1', anoOrcamentario: null },
            after: { negociacaoId: 'deal-1', anoOrcamentario: '2027' },
            diff: { anoOrcamentario: { before: null, after: '2027' } },
          },
        },
      ]),
    ).toEqual(new Map([['deal-1', 'lawyer']]));
  });

  it('should ignore changes to fields outside the summary', () => {
    expect(
      getPrecaturDealSummaryAffectedDealIds([
        {
          properties: {
            before: { negociacaoId: 'deal-1' },
            after: { negociacaoId: 'deal-1' },
            diff: { parecerJuridico: { before: null, after: 'ok' } },
          },
        },
      ]).size,
    ).toBe(0);
  });

  it('should recompute both deals when the analysis moves to another deal', () => {
    expect(
      [
        ...getPrecaturDealSummaryAffectedDealIds([
          {
            properties: {
              before: { negociacaoId: 'deal-old' },
              after: { negociacaoId: 'deal-new' },
              diff: { negociacaoId: { before: 'deal-old', after: 'deal-new' } },
            },
          },
        ]).keys(),
      ].sort(),
    ).toEqual(['deal-new', 'deal-old']);
  });

  it('should always recompute on events without diff (created, deleted)', () => {
    expect(
      [
        ...getPrecaturDealSummaryAffectedDealIds([
          { properties: { after: { negociacaoId: 'deal-1' } } },
          { properties: { before: { negociacaoId: 'deal-2' } } },
          { properties: { after: { negociacaoId: null } } },
        ]).keys(),
      ].sort(),
    ).toEqual(['deal-1', 'deal-2']);
  });
});
