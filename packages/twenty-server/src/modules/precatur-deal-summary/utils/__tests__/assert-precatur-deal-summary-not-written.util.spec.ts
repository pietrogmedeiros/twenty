import { assertPrecaturDealSummaryNotWritten } from 'src/modules/precatur-deal-summary/utils/assert-precatur-deal-summary-not-written.util';

describe('assertPrecaturDealSummaryNotWritten', () => {
  it('should refuse a person writing a mirrored field', () => {
    expect(() =>
      assertPrecaturDealSummaryNotWritten({ type: 'user' }, [
        { analiseAnoOrcamentario: '2030' },
      ]),
    ).toThrow('analiseAnoOrcamentario');
  });

  it('should refuse workflows and AI agents (application)', () => {
    expect(() =>
      assertPrecaturDealSummaryNotWritten({ type: 'application' }, [
        { analisePendencias: { markdown: 'x', blocknote: null } },
      ]),
    ).toThrow('analisePendencias');
  });

  it('should let the API key fill the deals (initial load script)', () => {
    expect(() =>
      assertPrecaturDealSummaryNotWritten({ type: 'apiKey' }, [
        { analiseAnoOrcamentario: '2030' },
      ]),
    ).not.toThrow();
  });

  it('should let a person edit the other deal fields', () => {
    expect(() =>
      assertPrecaturDealSummaryNotWritten({ type: 'user' }, [
        { telefone: '27999999999', propostaMaxima: null },
      ]),
    ).not.toThrow();
  });
});
