import {
  buildPrecaturJuridicoLossDetail,
  getPrecaturJuridicoRejectionReasonLabel,
} from 'src/modules/precatur-juridico/utils/build-precatur-juridico-loss-detail.util';

describe('buildPrecaturJuridicoLossDetail', () => {
  it('should tell who rejected, the reason and the detail', () => {
    expect(
      buildPrecaturJuridicoLossDetail({
        actorName: 'Vitória Rossato',
        reason: 'BLOQUEIO_PENHORA',
        detail: ' há bloqueio do precatório no cumprimento coletivo ',
      }),
    ).toBe(
      'Reprovado no jurídico por Vitória Rossato: Bloqueio / penhora do crédito — há bloqueio do precatório no cumprimento coletivo',
    );
  });

  it('should still say it was rejected without the optional parts', () => {
    expect(buildPrecaturJuridicoLossDetail({})).toBe('Reprovado no jurídico');
    expect(
      buildPrecaturJuridicoLossDetail({ reason: 'OUTRO', detail: '  ' }),
    ).toBe('Reprovado no jurídico: Outro (explicar no detalhe)');
  });
});

describe('getPrecaturJuridicoRejectionReasonLabel', () => {
  it('should keep an unknown value as it came', () => {
    expect(getPrecaturJuridicoRejectionReasonLabel('NOVO_MOTIVO')).toBe(
      'NOVO_MOTIVO',
    );
    expect(getPrecaturJuridicoRejectionReasonLabel(null)).toBeUndefined();
  });
});
