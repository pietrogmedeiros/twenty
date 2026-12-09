import {
  getPrecaturJuridicoDecision,
  getPrecaturJuridicoEffectiveAnalysisStatus,
  getPrecaturJuridicoGateDecision,
} from 'src/modules/precatur-juridico/utils/get-precatur-juridico-decision.util';

describe('getPrecaturJuridicoGateDecision', () => {
  it('should treat Due, final analysis and documentation as a finished pre-analysis for the gates', () => {
    expect(getPrecaturJuridicoGateDecision('DUE')).toBe(
      'PRE_ANALISE_FINALIZADA',
    );
    expect(getPrecaturJuridicoGateDecision('ANALISE_DEFINITIVA')).toBe(
      'PRE_ANALISE_FINALIZADA',
    );
    expect(getPrecaturJuridicoGateDecision('DOCUMENTACAO')).toBe(
      'PRE_ANALISE_FINALIZADA',
    );
  });

  it('should keep the card decision for every status without a stage of its own', () => {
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

  it('should show on the card which stage the analysis is waiting on', () => {
    expect(getPrecaturJuridicoDecision('PRE_ANALISE_AUTOMATICA')).toBe(
      'AGUARDANDO',
    );
    expect(getPrecaturJuridicoDecision('DIREITO_CREDITORIO')).toBe(
      'AGUARDANDO',
    );
    expect(getPrecaturJuridicoDecision('PRE_ANALISE_FINALIZADA')).toBe(
      'PRE_ANALISE_FINALIZADA',
    );
    expect(getPrecaturJuridicoDecision('DUE')).toBe('AGUARDANDO_DUE');
    expect(getPrecaturJuridicoDecision('ANALISE_DEFINITIVA')).toBe(
      'AGUARDANDO_ANALISE_DEFINITIVA',
    );
    expect(getPrecaturJuridicoDecision('DOCUMENTACAO')).toBe(
      'AGUARDANDO_DOCUMENTACAO',
    );
  });
});

describe('getPrecaturJuridicoEffectiveAnalysisStatus', () => {
  it('should read the stored stage of an analysis parked by the commercial loss', () => {
    expect(
      getPrecaturJuridicoEffectiveAnalysisStatus({
        status: 'PERDIDO_COMERCIAL',
        etapaAntesPerdaComercial: 'APROVADO',
      }),
    ).toBe('APROVADO');
  });

  it('should fall back to the pre-analysis when the stored stage is missing', () => {
    expect(
      getPrecaturJuridicoEffectiveAnalysisStatus({
        status: 'PERDIDO_COMERCIAL',
        etapaAntesPerdaComercial: null,
      }),
    ).toBe('PRE_ANALISE_AUTOMATICA');
  });

  it('should keep the status of any other analysis', () => {
    expect(
      getPrecaturJuridicoEffectiveAnalysisStatus({
        status: 'DUE',
        etapaAntesPerdaComercial: 'APROVADO',
      }),
    ).toBe('DUE');
  });
});
