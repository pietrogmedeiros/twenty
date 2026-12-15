import { assertPrecaturContractualFeesNotWritten } from 'src/modules/precatur-honorarios/utils/assert-precatur-contractual-fees-not-written.util';

const FEES = {
  honorariosContratuaisValor: { amountMicros: 1, currencyCode: 'BRL' },
};

describe('assertPrecaturContractualFeesNotWritten', () => {
  it('should let a person write and clear the fees (calculation made outside the calculator)', () => {
    expect(() =>
      assertPrecaturContractualFeesNotWritten({ type: 'user' }, [FEES]),
    ).not.toThrow();
    expect(() =>
      assertPrecaturContractualFeesNotWritten({ type: 'user' }, [
        { name: 'ok' },
        { honorariosContratuaisValor: null },
      ]),
    ).not.toThrow();
  });

  it('should refuse workflows and AI agents (application) writing the fees, even as empty', () => {
    expect(() =>
      assertPrecaturContractualFeesNotWritten({ type: 'application' }, [FEES]),
    ).toThrow();
    expect(() =>
      assertPrecaturContractualFeesNotWritten({ type: 'application' }, [
        { name: 'ok' },
        { honorariosContratuaisValor: null },
      ]),
    ).toThrow();
  });

  it('should let workflows and AI agents write the other fields', () => {
    expect(() =>
      assertPrecaturContractualFeesNotWritten({ type: 'application' }, [
        { honorariosContratuaisPercentual: 30 },
      ]),
    ).not.toThrow();
  });

  it('should guard the copy of the fees on the deal the same way', () => {
    const dealFees = {
      analiseHonorariosValor: { amountMicros: 1, currencyCode: 'BRL' },
    };

    expect(() =>
      assertPrecaturContractualFeesNotWritten(
        { type: 'application' },
        [dealFees],
        'analiseHonorariosValor',
      ),
    ).toThrow();
    expect(() =>
      assertPrecaturContractualFeesNotWritten(
        { type: 'user' },
        [dealFees],
        'analiseHonorariosValor',
      ),
    ).not.toThrow();
    // O campo da análise não existe no negócio
    expect(() =>
      assertPrecaturContractualFeesNotWritten({ type: 'application' }, [
        dealFees,
      ]),
    ).not.toThrow();
  });

  it('should let the pre-analysis integration (API key) and the system write the fees', () => {
    for (const type of ['apiKey', 'system'] as const) {
      expect(() =>
        assertPrecaturContractualFeesNotWritten({ type }, [FEES]),
      ).not.toThrow();
    }
  });
});
