import { assertPrecaturContractualFeesNotWritten } from 'src/modules/precatur-honorarios/utils/assert-precatur-contractual-fees-not-written.util';

const FEES = {
  honorariosContratuaisValor: { amountMicros: 1, currencyCode: 'BRL' },
};

describe('assertPrecaturContractualFeesNotWritten', () => {
  it('should refuse a person writing the fees, even as empty', () => {
    expect(() =>
      assertPrecaturContractualFeesNotWritten({ type: 'user' }, [FEES]),
    ).toThrow();
    expect(() =>
      assertPrecaturContractualFeesNotWritten({ type: 'user' }, [
        { name: 'ok' },
        { honorariosContratuaisValor: null },
      ]),
    ).toThrow();
  });

  it('should let a person write the other fields', () => {
    expect(() =>
      assertPrecaturContractualFeesNotWritten({ type: 'user' }, [
        { honorariosContratuaisPercentual: 30 },
      ]),
    ).not.toThrow();
  });

  it('should refuse workflows and AI agents (application) writing the fees', () => {
    expect(() =>
      assertPrecaturContractualFeesNotWritten({ type: 'application' }, [FEES]),
    ).toThrow();
  });

  it('should let the pre-analysis integration (API key) and the system write the fees', () => {
    for (const type of ['apiKey', 'system'] as const) {
      expect(() =>
        assertPrecaturContractualFeesNotWritten({ type }, [FEES]),
      ).not.toThrow();
    }
  });
});
