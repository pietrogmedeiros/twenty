import { getPrecaturJuridicoGateBlock } from 'src/modules/precatur-juridico/utils/get-precatur-juridico-gate-block.util';

// Mesma ordem do funil da Negociação no CRM
const stageOptions = [
  { value: 'NOVO_LEAD', position: 0 },
  { value: 'QUALIFICACAO', position: 1 },
  { value: 'JURIDICO_NO_PIPELINE', position: 2 },
  { value: 'PROPOSTA_ENVIADA', position: 3 },
  { value: 'EM_NEGOCIACAO', position: 4 },
  { value: 'FECHADO', position: 5 },
  { value: 'PERDIDO', position: 6 },
  { value: 'STAND_BY', position: 7 },
];

describe('getPrecaturJuridicoGateBlock', () => {
  describe('leaving Jurídico (proposal)', () => {
    it('should block while the pre-analysis is not finished', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'JURIDICO_NO_PIPELINE',
          targetStage: 'PROPOSTA_ENVIADA',
          decision: 'AGUARDANDO',
        }),
      ).toBe('WAITING_DECISION');
    });

    it('should release the proposal when the pre-analysis is finished', () => {
      for (const targetStage of ['PROPOSTA_ENVIADA', 'EM_NEGOCIACAO']) {
        expect(
          getPrecaturJuridicoGateBlock({
            stageOptions,
            currentStage: 'JURIDICO_NO_PIPELINE',
            targetStage,
            decision: 'PRE_ANALISE_FINALIZADA',
          }),
        ).toBeNull();
      }
    });

    it('should also release the proposal after a final approval', () => {
      for (const decision of ['APROVADO', 'COM_RESSALVAS'] as const) {
        expect(
          getPrecaturJuridicoGateBlock({
            stageOptions,
            currentStage: 'JURIDICO_NO_PIPELINE',
            targetStage: 'PROPOSTA_ENVIADA',
            decision,
          }),
        ).toBeNull();
      }
    });

    it('should block skipping over Jurídico without an analysis', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'QUALIFICACAO',
          targetStage: 'PROPOSTA_ENVIADA',
          decision: null,
        }),
      ).toBe('WAITING_DECISION');
    });

    it('should report a rejected analysis', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'JURIDICO_NO_PIPELINE',
          targetStage: 'PROPOSTA_ENVIADA',
          decision: 'REPROVADO',
        }),
      ).toBe('REJECTED');
    });
  });

  describe('reaching Fechado', () => {
    it('should block while the analysis is only pre-analysed', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'EM_NEGOCIACAO',
          targetStage: 'FECHADO',
          decision: 'PRE_ANALISE_FINALIZADA',
        }),
      ).toBe('WAITING_APPROVAL');
    });

    it('should block while Due / final analysis are running', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'EM_NEGOCIACAO',
          targetStage: 'FECHADO',
          decision: 'AGUARDANDO',
        }),
      ).toBe('WAITING_APPROVAL');
    });

    it('should release when approved or approved with caveats', () => {
      for (const decision of ['APROVADO', 'COM_RESSALVAS'] as const) {
        expect(
          getPrecaturJuridicoGateBlock({
            stageOptions,
            currentStage: 'EM_NEGOCIACAO',
            targetStage: 'FECHADO',
            decision,
          }),
        ).toBeNull();
      }
    });

    it('should report a rejected analysis', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'EM_NEGOCIACAO',
          targetStage: 'FECHADO',
          decision: 'REPROVADO',
        }),
      ).toBe('REJECTED');
    });

    it('should not stop a deal that already passed Jurídico without any analysis', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'EM_NEGOCIACAO',
          targetStage: 'FECHADO',
          decision: null,
        }),
      ).toBeNull();
    });

    it('should need approval when reopening a lost deal straight into Fechado', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'PERDIDO',
          targetStage: 'FECHADO',
          decision: 'REPROVADO',
        }),
      ).toBe('REJECTED');
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'PERDIDO',
          targetStage: 'FECHADO',
          decision: 'APROVADO',
        }),
      ).toBeNull();
    });

    it('should need approval even when jumping straight from Jurídico', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'JURIDICO_NO_PIPELINE',
          targetStage: 'FECHADO',
          decision: 'PRE_ANALISE_FINALIZADA',
        }),
      ).toBe('WAITING_APPROVAL');
    });
  });

  it('should always allow going back, staying, or moving to Perdido', () => {
    for (const targetStage of [
      'QUALIFICACAO',
      'JURIDICO_NO_PIPELINE',
      'PERDIDO',
    ]) {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'JURIDICO_NO_PIPELINE',
          targetStage,
          decision: 'AGUARDANDO',
        }),
      ).toBeNull();
    }
  });

  it('should not affect moves between the proposal stages', () => {
    expect(
      getPrecaturJuridicoGateBlock({
        stageOptions,
        currentStage: 'PROPOSTA_ENVIADA',
        targetStage: 'EM_NEGOCIACAO',
        decision: 'PRE_ANALISE_FINALIZADA',
      }),
    ).toBeNull();
  });

  it('should do nothing when the workspace has no Jurídico stage', () => {
    expect(
      getPrecaturJuridicoGateBlock({
        stageOptions: stageOptions.filter(
          (option) => option.value !== 'JURIDICO_NO_PIPELINE',
        ),
        currentStage: 'EM_NEGOCIACAO',
        targetStage: 'FECHADO',
        decision: null,
      }),
    ).toBeNull();
  });

  describe('Stand by (fora da fila, depois do Fechado na lista)', () => {
    it('should let any deal go to Stand by, even before the Jurídico', () => {
      for (const currentStage of [
        'NOVO_LEAD',
        'JURIDICO_NO_PIPELINE',
        'EM_NEGOCIACAO',
      ]) {
        expect(
          getPrecaturJuridicoGateBlock({
            stageOptions,
            currentStage,
            targetStage: 'STAND_BY',
            decision: currentStage === 'NOVO_LEAD' ? null : 'AGUARDANDO',
          }),
        ).toBeNull();
      }
    });

    it('should not let a deal without analysis jump from Stand by to Fechado', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'STAND_BY',
          targetStage: 'FECHADO',
          decision: null,
        }),
      ).toBe('WAITING_APPROVAL');
    });

    it('should let an approved deal leave Stand by for Fechado', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'STAND_BY',
          targetStage: 'FECHADO',
          decision: 'APROVADO',
        }),
      ).toBeNull();
    });
  });

  describe('saindo de Stand by ou Perdido (como se estivesse antes do Jurídico)', () => {
    it.each(['STAND_BY', 'PERDIDO'])(
      'should not let a deal without analysis go from %s to the proposal',
      (currentStage) => {
        expect(
          getPrecaturJuridicoGateBlock({
            stageOptions,
            currentStage,
            targetStage: 'EM_NEGOCIACAO',
            decision: null,
          }),
        ).toBe('WAITING_DECISION');
      },
    );

    it.each(['STAND_BY', 'PERDIDO'])(
      'should not let a deal without analysis go from %s to Fechado',
      (currentStage) => {
        expect(
          getPrecaturJuridicoGateBlock({
            stageOptions,
            currentStage,
            targetStage: 'FECHADO',
            decision: null,
          }),
        ).toBe('WAITING_APPROVAL');
      },
    );

    it('should not let a pending analysis skip the Jurídico through Stand by', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'STAND_BY',
          targetStage: 'PROPOSTA_ENVIADA',
          decision: 'AGUARDANDO',
        }),
      ).toBe('WAITING_DECISION');
    });

    it('should let a deal with the pre-analysis finished come back to the proposal', () => {
      expect(
        getPrecaturJuridicoGateBlock({
          stageOptions,
          currentStage: 'PERDIDO',
          targetStage: 'PROPOSTA_ENVIADA',
          decision: 'PRE_ANALISE_FINALIZADA',
        }),
      ).toBeNull();
    });

    it('should let any deal go back to the start of the funnel or to the Jurídico', () => {
      for (const targetStage of ['NOVO_LEAD', 'JURIDICO_NO_PIPELINE']) {
        expect(
          getPrecaturJuridicoGateBlock({
            stageOptions,
            currentStage: 'STAND_BY',
            targetStage,
            decision: null,
          }),
        ).toBeNull();
      }
    });
  });
});
