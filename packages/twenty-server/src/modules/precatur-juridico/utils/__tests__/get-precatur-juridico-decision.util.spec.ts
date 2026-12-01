import {
  getPrecaturJuridicoDecision,
  getPrecaturJuridicoGateDecision,
} from 'src/modules/precatur-juridico/utils/get-precatur-juridico-decision.util';

describe('getPrecaturJuridicoGateDecision', () => {
  it('should treat Due and final analysis as a finished pre-analysis for the gates', () => {
    expect(getPrecaturJuridicoGateDecision('DUE')).toBe(
      'PRE_ANALISE_FINALIZADA',
    );
    expect(getPrecaturJuridicoGateDecision('ANALISE_DEFINITIVA')).toBe(
      'PRE_ANALISE_FINALIZADA',
    );
  });

  it('should keep the card decision for every other status', () => {
    for (const status of [
      'PRE_ANALISE_AUTOMATICA',
      'PRE_ANALISE_FINALIZADA',
      'APROVADO',
      'COM_RESSALVAS',
      'REPROVADO',
      null,
    ]) {
      expect(getPrecaturJuridicoGateDecision(status)).toBe(
        getPrecaturJuridicoDecision(status),
      );
    }
  });

  it('should still show Aguardando on the card while in Due', () => {
    expect(getPrecaturJuridicoDecision('DUE')).toBe('AGUARDANDO');
  });
});
