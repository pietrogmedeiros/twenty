import { getPrecaturDealSummaryUpdate } from 'src/modules/precatur-deal-summary/utils/get-precatur-deal-summary-update.util';

const EMPTY_DEAL = {
  analiseAnoOrcamentario: null,
  analisePrevisaoPagamento: null,
  analiseAnoPagadorEnte: null,
  analiseValorAtualizado: { amountMicros: null, currencyCode: 'BRL' },
  analiseHonorariosPercentual: null,
  analisePendencias: { blocknote: null, markdown: null },
  analisePendenciaComercial: null,
};

describe('getPrecaturDealSummaryUpdate', () => {
  it('should copy every mirrored field from the analysis', () => {
    expect(
      getPrecaturDealSummaryUpdate(EMPTY_DEAL, {
        anoOrcamentario: '2027',
        previsaoPagamentoAno: 'Direito creditório',
        anoPagadorEnte: 2025,
        calculoAtualizadoValor: {
          amountMicros: '150000000000',
          currencyCode: 'BRL',
        },
        honorariosContratuaisPercentual: 30,
        pendenciasProvidenciar: {
          blocknote: '[{"type":"paragraph"}]',
          markdown: 'Certidão de casamento',
        },
        pendenciaComercial: ['PENDENCIA_COMERCIAL'],
      }),
    ).toEqual({
      analiseAnoOrcamentario: '2027',
      analisePrevisaoPagamento: 'Direito creditório',
      analiseAnoPagadorEnte: 2025,
      analiseValorAtualizado: {
        amountMicros: 150000000000,
        currencyCode: 'BRL',
      },
      analiseHonorariosPercentual: 30,
      analisePendencias: {
        blocknote: '[{"type":"paragraph"}]',
        markdown: 'Certidão de casamento',
      },
      analisePendenciaComercial: ['PENDENCIA_COMERCIAL'],
    });
  });

  it('should write nothing when the deal already matches', () => {
    expect(
      getPrecaturDealSummaryUpdate(
        {
          ...EMPTY_DEAL,
          analiseAnoOrcamentario: '2027',
          analiseValorAtualizado: {
            amountMicros: '150000000000',
            currencyCode: 'BRL',
          },
        },
        {
          anoOrcamentario: '2027',
          calculoAtualizadoValor: {
            amountMicros: 150000000000,
            currencyCode: 'BRL',
          },
          pendenciasProvidenciar: { blocknote: '', markdown: '' },
        },
      ),
    ).toEqual({});
  });

  it('should clear the mirrored fields when the deal has no analysis', () => {
    expect(
      getPrecaturDealSummaryUpdate(
        {
          ...EMPTY_DEAL,
          analiseAnoOrcamentario: '2027',
          analiseHonorariosPercentual: 30,
          analiseValorAtualizado: { amountMicros: 1, currencyCode: 'BRL' },
        },
        null,
      ),
    ).toEqual({
      analiseAnoOrcamentario: null,
      analiseHonorariosPercentual: null,
      analiseValorAtualizado: { amountMicros: null, currencyCode: 'BRL' },
    });
  });

  it('should keep zero as a value (0% of fees is filled)', () => {
    expect(
      getPrecaturDealSummaryUpdate(EMPTY_DEAL, {
        honorariosContratuaisPercentual: 0,
      }),
    ).toEqual({ analiseHonorariosPercentual: 0 });
  });

  it('should ignore the currency code when there is no amount', () => {
    expect(
      getPrecaturDealSummaryUpdate(
        {
          ...EMPTY_DEAL,
          analiseValorAtualizado: { amountMicros: null, currencyCode: '' },
        },
        { calculoAtualizadoValor: { amountMicros: null, currencyCode: 'BRL' } },
      ),
    ).toEqual({});
  });

  it('should only touch the mirrored fields that exist in the workspace', () => {
    expect(
      getPrecaturDealSummaryUpdate(
        {},
        { anoOrcamentario: '2027', honorariosContratuaisPercentual: 30 },
        [
          {
            analysisField: 'anoOrcamentario',
            dealField: 'analiseAnoOrcamentario',
            kind: 'text',
          },
        ],
      ),
    ).toEqual({ analiseAnoOrcamentario: '2027' });
  });

  it('should never write NaN', () => {
    expect(
      getPrecaturDealSummaryUpdate(
        { ...EMPTY_DEAL, analiseAnoPagadorEnte: 2025 },
        { anoPagadorEnte: 'sem ano' },
      ),
    ).toEqual({ analiseAnoPagadorEnte: null });
  });

  it('should mirror the commercial-pending tag and clear it when removed', () => {
    const tagged = {
      ...EMPTY_DEAL,
      analisePendenciaComercial: ['PENDENCIA_COMERCIAL'],
    };

    // Mesmas etiquetas em outra ordem/repetidas: nada a gravar
    expect(
      getPrecaturDealSummaryUpdate(tagged, {
        pendenciaComercial: ['PENDENCIA_COMERCIAL', 'PENDENCIA_COMERCIAL'],
      }),
    ).toEqual({});
    // Advogado tirou a tag ([] ou null): o negócio fica sem
    expect(
      getPrecaturDealSummaryUpdate(tagged, { pendenciaComercial: [] }),
    ).toEqual({ analisePendenciaComercial: null });
    expect(
      getPrecaturDealSummaryUpdate(
        { ...EMPTY_DEAL, analisePendenciaComercial: [] },
        { pendenciaComercial: null },
      ),
    ).toEqual({});
  });
});
