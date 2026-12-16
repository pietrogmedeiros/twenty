import {
  getChangedFrozenPaymentFields,
  getPrecaturPaidReconcileUpdates,
} from 'src/modules/precatur-payment-mirror/utils/get-precatur-paid-reconcile-updates.util';
import { getPrecaturPaidPaymentDealUpdate } from 'src/modules/precatur-payment-mirror/utils/get-precatur-paid-payment-deal-update.util';
import { getPrecaturPaymentMirrorUpdate } from 'src/modules/precatur-payment-mirror/utils/get-precatur-payment-mirror-update.util';
import { getPrecaturPaymentMirrorWrittenField } from 'src/modules/precatur-payment-mirror/utils/get-precatur-payment-mirror-written-field.util';
import {
  getPrecaturPaymentMirrorFieldsFor,
  isPrecaturPaymentMirrored,
} from 'src/modules/precatur-payment-mirror/utils/is-precatur-payment-mirrored.util';

const BRL = (amountMicros: number | string | null) => ({
  amountMicros,
  currencyCode: 'BRL',
});

const EMPTY_PAYMENT = {
  cedenteNome: null,
  cedenteCpfCnpj: null,
  cedenteTelefone: null,
  dadosBancariosCedente: null,
  numeroProcesso: null,
  numeroPrecatorio: null,
  cessionario: null,
  previsaoPagamento: null,
  valorAtualizado: BRL(null),
  valorAquisicao: BRL(null),
  valor: BRL(null),
  dividaCedente: BRL(null),
};

const DEAL = {
  nomeCedente: 'Maria Exemplo',
  cpfCnpjCedente: '000.000.000-00',
  telefone: '(27) 90000-0000',
  dadosBancarios: 'Banco 001, ag. 1234, cc 5678-9',
  numeroProcesso: '0000000-00.2020.8.08.0024',
  numeroPrecatorio: '0000001-00.2025.8.08.0000',
  cessionario: 'Precatur',
  analisePrevisaoPagamento: '2027',
  analiseValorAtualizado: BRL('150000000000'),
  valorDesembolso: BRL(60_000_000_000),
  valorCedente: BRL(45_000_000_000),
  dividaCedente: BRL(15_000_000_000),
};

describe('isPrecaturPaymentMirrored', () => {
  it('should mirror the payment to the assignor linked to a deal', () => {
    expect(
      isPrecaturPaymentMirrored({
        negociacaoId: 'deal',
        tipo: 'PAGAMENTO_AO_CEDENTE',
      }),
    ).toBe(true);
    expect(
      isPrecaturPaymentMirrored({ negociacaoId: 'deal', tipo: null }),
    ).toBe(true);
  });

  it('should not mirror a payment without deal or received from the debtor', () => {
    expect(
      isPrecaturPaymentMirrored({
        negociacaoId: null,
        tipo: 'PAGAMENTO_AO_CEDENTE',
      }),
    ).toBe(false);
    expect(
      isPrecaturPaymentMirrored({
        negociacaoId: 'deal',
        tipo: 'RECEBIMENTO_DO_ENTE',
      }),
    ).toBe(false);
  });
});

describe('getPrecaturPaymentMirrorUpdate', () => {
  it('should copy every mirrored field from the deal', () => {
    expect(getPrecaturPaymentMirrorUpdate(EMPTY_PAYMENT, DEAL)).toEqual({
      cedenteNome: 'Maria Exemplo',
      cedenteCpfCnpj: '000.000.000-00',
      cedenteTelefone: '(27) 90000-0000',
      dadosBancariosCedente: 'Banco 001, ag. 1234, cc 5678-9',
      numeroProcesso: '0000000-00.2020.8.08.0024',
      numeroPrecatorio: '0000001-00.2025.8.08.0000',
      cessionario: 'Precatur',
      previsaoPagamento: '2027',
      valorAtualizado: BRL(150_000_000_000),
      valorAquisicao: BRL(60_000_000_000),
      valor: BRL(45_000_000_000),
      dividaCedente: BRL(15_000_000_000),
    });
  });

  it('should write nothing when the payment already matches', () => {
    expect(
      getPrecaturPaymentMirrorUpdate(
        {
          ...EMPTY_PAYMENT,
          ...getPrecaturPaymentMirrorUpdate(EMPTY_PAYMENT, DEAL),
          valor: BRL('45000000000'),
        },
        DEAL,
      ),
    ).toEqual({});
  });

  it('should clear what the deal cleared', () => {
    expect(
      getPrecaturPaymentMirrorUpdate(
        { ...EMPTY_PAYMENT, cessionario: 'Precatur', valor: BRL(1) },
        { ...DEAL, cessionario: '', valorCedente: BRL(null) },
      ),
    ).toMatchObject({ cessionario: null, valor: BRL(null) });
  });
});

describe('getPrecaturPaymentMirrorFieldsFor', () => {
  it('should freeze the values once the payment to the assignor is paid', () => {
    const names = (payment: Record<string, unknown>) =>
      getPrecaturPaymentMirrorFieldsFor(payment).map(
        ({ paymentField }) => paymentField,
      );

    expect(names({ negociacaoId: 'deal', status: 'PREVISTO' })).toContain(
      'valor',
    );
    for (const status of ['PAGO', 'CONCILIADO']) {
      const paid = names({ negociacaoId: 'deal', status });

      expect(paid).not.toContain('valor');
      expect(paid).not.toContain('valorAquisicao');
      expect(paid).not.toContain('dadosBancariosCedente');
      expect(paid).toContain('cedenteNome');
      expect(paid).toContain('dividaCedente');
    }
    expect(names({ negociacaoId: null })).toEqual([]);
  });
});

describe('getPrecaturPaymentMirrorWrittenField', () => {
  const MIRRORED = {
    negociacaoId: 'deal',
    tipo: 'PAGAMENTO_AO_CEDENTE',
    status: 'PREVISTO',
  };

  it('should lock the mirrored fields of a payment that mirrors a deal', () => {
    expect(
      getPrecaturPaymentMirrorWrittenField({ cedenteNome: 'X' }, MIRRORED)
        ?.paymentField,
    ).toBe('cedenteNome');
    expect(
      getPrecaturPaymentMirrorWrittenField({ valor: BRL(1) }, MIRRORED)
        ?.paymentField,
    ).toBe('valor');
  });

  it('should let any field be written on a payment that does not mirror', () => {
    expect(
      getPrecaturPaymentMirrorWrittenField(
        { cessionario: 'X', valorAquisicao: BRL(1) },
        { negociacaoId: 'deal', tipo: 'RECEBIMENTO_DO_ENTE' },
      ),
    ).toBeUndefined();
    expect(
      getPrecaturPaymentMirrorWrittenField(
        { valor: BRL(1), cedenteNome: 'X' },
        null,
      ),
    ).toBeUndefined();
  });

  it('should lock the bank data until the payment is paid', () => {
    expect(
      getPrecaturPaymentMirrorWrittenField(
        { dadosBancariosCedente: 'PIX 1' },
        MIRRORED,
      )?.paymentField,
    ).toBe('dadosBancariosCedente');
    expect(
      getPrecaturPaymentMirrorWrittenField(
        { dadosBancariosCedente: 'PIX 1' },
        { ...MIRRORED, status: 'PAGO' },
      ),
    ).toBeUndefined();
  });

  it('should free the values (only) of a paid payment', () => {
    const paid = { ...MIRRORED, status: 'PAGO' };

    expect(
      getPrecaturPaymentMirrorWrittenField(
        { valor: BRL(1), valorAquisicao: BRL(2) },
        paid,
      ),
    ).toBeUndefined();
    expect(
      getPrecaturPaymentMirrorWrittenField({ cessionario: 'X' }, paid)
        ?.paymentField,
    ).toBe('cessionario');
    expect(
      getPrecaturPaymentMirrorWrittenField(
        { valor: BRL(1), status: 'PAGO' },
        MIRRORED,
      ),
    ).toBeUndefined();
  });

  it('should judge the payment as it will be after the write', () => {
    expect(
      getPrecaturPaymentMirrorWrittenField(
        { valor: BRL(1), negociacaoId: 'deal' },
        { negociacaoId: null, tipo: null },
      )?.paymentField,
    ).toBe('valor');
    expect(
      getPrecaturPaymentMirrorWrittenField(
        { valor: BRL(1), tipo: 'RECEBIMENTO_DO_ENTE' },
        MIRRORED,
      ),
    ).toBeUndefined();
  });

  it('should read the deal written through the relation', () => {
    expect(
      getPrecaturPaymentMirrorWrittenField(
        { valor: BRL(1), negociacao: { connect: { where: { id: 'deal' } } } },
        MIRRORED,
      )?.paymentField,
    ).toBe('valor');
    expect(
      getPrecaturPaymentMirrorWrittenField(
        { valor: BRL(1), negociacao: { disconnect: true } },
        MIRRORED,
      ),
    ).toBeUndefined();
    expect(
      getPrecaturPaymentMirrorWrittenField(
        { valor: BRL(1), negociacao: { something: 'else' } },
        { negociacaoId: null },
      )?.paymentField,
    ).toBe('valor');
  });

  it('should let the payment own fields be edited', () => {
    expect(
      getPrecaturPaymentMirrorWrittenField(
        {
          valorVenda: BRL(1),
          dataEfetiva: '2026-12-16',
          formaPagamento: 'PIX',
        },
        MIRRORED,
      ),
    ).toBeUndefined();
  });
});

describe('getPrecaturPaidPaymentDealUpdate', () => {
  const PAID = {
    negociacaoId: 'deal',
    tipo: 'PAGAMENTO_AO_CEDENTE',
    status: 'PAGO',
    valor: BRL(45_000_000_000),
    valorAquisicao: BRL(60_000_000_000),
  };
  const DEAL_VALUES = {
    valorCedente: BRL(45_000_000_000),
    valorDesembolso: BRL(60_000_000_000),
  };

  it('should send the corrected bank data of a paid payment back to the deal', () => {
    expect(
      getPrecaturPaidPaymentDealUpdate(
        { ...PAID, dadosBancariosCedente: 'Banco 1' },
        { ...PAID, dadosBancariosCedente: 'PIX 2' },
        { ...DEAL_VALUES, dadosBancarios: 'Banco 1' },
      ),
    ).toEqual({ dadosBancarios: 'PIX 2' });
  });

  it('should send the corrected value of a paid payment back to the deal', () => {
    expect(
      getPrecaturPaidPaymentDealUpdate(
        PAID,
        { ...PAID, valor: BRL(46_000_000_000) },
        DEAL_VALUES,
      ),
    ).toEqual({ valorCedente: BRL(46_000_000_000) });
  });

  it('should send nothing when the values did not change or the payment is not paid', () => {
    expect(
      getPrecaturPaidPaymentDealUpdate(
        PAID,
        { ...PAID, dataEfetiva: '2026-12-16' },
        { valorCedente: BRL(1), valorDesembolso: BRL(1) },
      ),
    ).toEqual({});
    expect(
      getPrecaturPaidPaymentDealUpdate(
        { ...PAID, status: 'PREVISTO' },
        { ...PAID, status: 'PREVISTO', valor: BRL(1) },
        DEAL_VALUES,
      ),
    ).toEqual({});
    expect(
      getPrecaturPaidPaymentDealUpdate(
        PAID,
        { ...PAID, tipo: 'RECEBIMENTO_DO_ENTE', valor: BRL(1) },
        DEAL_VALUES,
      ),
    ).toEqual({});
  });

  it('should send the value typed together with the payment being marked paid', () => {
    expect(
      getPrecaturPaidPaymentDealUpdate(
        { ...PAID, status: 'PREVISTO' },
        { ...PAID, valorAquisicao: BRL(61_000_000_000) },
        DEAL_VALUES,
      ),
    ).toEqual({ valorDesembolso: BRL(61_000_000_000) });
  });
});

describe('getPrecaturPaidReconcileUpdates', () => {
  const PAYMENT = {
    valor: BRL(45_000_000_000),
    valorAquisicao: BRL(null),
    dadosBancariosCedente: null,
  };
  const DEAL_VALUES = {
    valorCedente: BRL(46_000_000_000),
    valorDesembolso: BRL(60_000_000_000),
    dadosBancarios: 'PIX 1',
  };

  it('should fill the empty side and let the deal win when just marked paid', () => {
    expect(
      getPrecaturPaidReconcileUpdates(PAYMENT, DEAL_VALUES, {
        preferDeal: true,
      }),
    ).toEqual({
      paymentUpdate: {
        valor: BRL(46_000_000_000),
        valorAquisicao: BRL(60_000_000_000),
        dadosBancariosCedente: 'PIX 1',
      },
      dealUpdate: {},
    });
  });

  it('should let the payment win when it arrives already paid', () => {
    expect(
      getPrecaturPaidReconcileUpdates(
        PAYMENT,
        { ...DEAL_VALUES, dadosBancarios: '' },
        { preferDeal: false },
      ),
    ).toEqual({
      paymentUpdate: { valorAquisicao: BRL(60_000_000_000) },
      dealUpdate: { valorCedente: BRL(45_000_000_000) },
    });
  });

  it('should leave alone the fields typed in the same write', () => {
    expect(
      getPrecaturPaidReconcileUpdates(PAYMENT, DEAL_VALUES, {
        preferDeal: true,
        skipPaymentFields: ['valor', 'valorAquisicao', 'dadosBancariosCedente'],
      }),
    ).toEqual({ paymentUpdate: {}, dealUpdate: {} });
  });

  it('should list the frozen fields changed in a write', () => {
    expect(
      getChangedFrozenPaymentFields(
        { valor: BRL('1'), dadosBancariosCedente: 'A', status: 'PREVISTO' },
        { valor: BRL(1), dadosBancariosCedente: 'B', status: 'PAGO' },
      ),
    ).toEqual(['dadosBancariosCedente']);
  });
});
