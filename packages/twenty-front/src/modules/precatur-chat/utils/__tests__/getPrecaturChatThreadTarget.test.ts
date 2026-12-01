import {
  getPrecaturChatPrecatorioIdToResolve,
  getPrecaturChatThreadTarget,
} from '@/precatur-chat/utils/getPrecaturChatThreadTarget';

const analysisTarget = {
  targetObjectNameSingular: 'analiseJuridica',
  targetRecordId: 'analysis-1',
};

const own = (target: {
  targetObjectNameSingular: string;
  targetRecordId: string;
}) => ({
  ...target,
  anchorLabel: null,
  isAnchored: false,
  isResolving: false,
  hasSeveralDeals: false,
});

describe('getPrecaturChatThreadTarget', () => {
  it('should send the analysis chat to the linked deal conversation', () => {
    expect(
      getPrecaturChatThreadTarget({
        target: analysisTarget,
        record: {
          id: 'analysis-1',
          negociacao: { id: 'deal-1', name: 'Negociação X' },
        },
        precatorioDeals: undefined,
      }),
    ).toEqual({
      targetObjectNameSingular: 'negociacao',
      targetRecordId: 'deal-1',
      anchorLabel: 'Negociação X',
      isAnchored: true,
      isResolving: false,
      hasSeveralDeals: false,
    });
  });

  it('should not use the analysis name as the deal name', () => {
    expect(
      getPrecaturChatThreadTarget({
        target: analysisTarget,
        record: {
          id: 'analysis-1',
          name: 'Análise X',
          negociacao: { id: 'd' },
        },
        precatorioDeals: undefined,
      }),
    ).toMatchObject({ targetRecordId: 'd', anchorLabel: null });
  });

  it('should keep the analysis own conversation when there is no linked deal, even with a precatório', () => {
    const record = {
      id: 'analysis-1',
      negociacao: null,
      precatorio: { id: 'precatorio-1' },
    };

    expect(
      getPrecaturChatPrecatorioIdToResolve({ target: analysisTarget, record }),
    ).toBeNull();
    expect(
      getPrecaturChatThreadTarget({
        target: analysisTarget,
        record,
        precatorioDeals: undefined,
      }),
    ).toEqual(own(analysisTarget));
  });

  it('should wait (no conversation) while the record is loading', () => {
    expect(
      getPrecaturChatThreadTarget({
        target: analysisTarget,
        record: undefined,
        precatorioDeals: undefined,
      }),
    ).toMatchObject({ isResolving: true, isAnchored: false });
  });

  it.each(['acompanhamentoPosCompra', 'direitoCreditorio', 'pagamento'])(
    'should send %s to its deal conversation',
    (objectName) => {
      expect(
        getPrecaturChatThreadTarget({
          target: { targetObjectNameSingular: objectName, targetRecordId: 'r' },
          record: { id: 'r', negociacao: { id: 'deal-1', name: 'N' } },
          precatorioDeals: undefined,
        }),
      ).toMatchObject({
        targetObjectNameSingular: 'negociacao',
        targetRecordId: 'deal-1',
        isAnchored: true,
      });
    },
  );

  describe('through the precatório', () => {
    const processTarget = {
      targetObjectNameSingular: 'processoAdministrativo',
      targetRecordId: 'process-1',
    };
    const processRecord = { id: 'process-1', precatorio: { id: 'prec-1' } };

    it('should ask for the deals of the precatório', () => {
      expect(
        getPrecaturChatPrecatorioIdToResolve({
          target: processTarget,
          record: processRecord,
        }),
      ).toBe('prec-1');
    });

    it('should wait while the deals are loading', () => {
      expect(
        getPrecaturChatThreadTarget({
          target: processTarget,
          record: processRecord,
          precatorioDeals: undefined,
        }),
      ).toMatchObject({ isResolving: true });
    });

    it('should use the only deal of the precatório', () => {
      expect(
        getPrecaturChatThreadTarget({
          target: processTarget,
          record: processRecord,
          precatorioDeals: [{ id: 'deal-1', name: 'Negócio' }],
        }),
      ).toMatchObject({
        targetObjectNameSingular: 'negociacao',
        targetRecordId: 'deal-1',
        anchorLabel: 'Negócio',
        isAnchored: true,
      });
    });

    it('should keep the own conversation when the precatório has several creditors', () => {
      expect(
        getPrecaturChatThreadTarget({
          target: processTarget,
          record: processRecord,
          precatorioDeals: [{ id: 'deal-1' }, { id: 'deal-2' }],
        }),
      ).toEqual({ ...own(processTarget), hasSeveralDeals: true });
    });

    it('should resolve the precatório page itself by its deals', () => {
      const precatorioTarget = {
        targetObjectNameSingular: 'precatorio',
        targetRecordId: 'prec-1',
      };

      expect(
        getPrecaturChatPrecatorioIdToResolve({
          target: precatorioTarget,
          record: null,
        }),
      ).toBe('prec-1');
      expect(
        getPrecaturChatThreadTarget({
          target: precatorioTarget,
          record: null,
          precatorioDeals: [{ id: 'deal-1' }],
        }),
      ).toMatchObject({ targetRecordId: 'deal-1', isAnchored: true });
      expect(
        getPrecaturChatThreadTarget({
          target: precatorioTarget,
          record: null,
          precatorioDeals: [],
        }),
      ).toEqual(own(precatorioTarget));
    });

    it('should prefer the payment deal over the precatório', () => {
      const paymentTarget = {
        targetObjectNameSingular: 'pagamento',
        targetRecordId: 'p',
      };
      const record = {
        id: 'p',
        negociacao: { id: 'deal-9' },
        precatorio: { id: 'prec-1' },
      };

      expect(
        getPrecaturChatPrecatorioIdToResolve({ target: paymentTarget, record }),
      ).toBeNull();
      expect(
        getPrecaturChatThreadTarget({
          target: paymentTarget,
          record,
          precatorioDeals: undefined,
        }),
      ).toMatchObject({ targetRecordId: 'deal-9' });
    });
  });

  it('should not redirect the chat of other objects', () => {
    const dealTarget = {
      targetObjectNameSingular: 'negociacao',
      targetRecordId: 'deal-1',
    };

    expect(
      getPrecaturChatThreadTarget({
        target: dealTarget,
        record: undefined,
        precatorioDeals: undefined,
      }),
    ).toEqual(own(dealTarget));
  });
});
