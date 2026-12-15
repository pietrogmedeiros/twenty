import {
  buildPrecaturCommercialPendingMessage,
  getPrecaturCommercialPendingChanges,
  toPrecaturCommercialPendingDetails,
} from 'src/modules/precatur-commercial-pending/utils/get-precatur-commercial-pending-changes.util';

const TAG = ['PENDENCIA_COMERCIAL'];

describe('getPrecaturCommercialPendingChanges', () => {
  it('should detect the tag being added and removed', () => {
    expect(
      getPrecaturCommercialPendingChanges([
        {
          before: { id: 'a1', pendenciaComercial: null },
          after: { id: 'a1', pendenciaComercial: TAG },
        },
        {
          before: { id: 'a2', pendenciaComercial: TAG },
          after: { id: 'a2', pendenciaComercial: [] },
        },
      ]),
    ).toEqual([
      { analysisId: 'a1', change: 'added' },
      { analysisId: 'a2', change: 'removed' },
    ]);
  });

  it('should keep who changed the tag', () => {
    expect(
      getPrecaturCommercialPendingChanges([
        {
          before: { id: 'a1', pendenciaComercial: null },
          after: { id: 'a1', pendenciaComercial: TAG },
          workspaceMemberId: 'member-1',
        },
      ]),
    ).toStrictEqual([
      { analysisId: 'a1', change: 'added', actorMemberId: 'member-1' },
    ]);
  });

  it('should count an analysis created with the tag as added', () => {
    expect(
      getPrecaturCommercialPendingChanges([
        { after: { id: 'a1', pendenciaComercial: TAG } },
        { after: { id: 'a2', pendenciaComercial: null } },
      ]),
    ).toEqual([{ analysisId: 'a1', change: 'added' }]);
  });

  it('should ignore updates that keep the tag as it was', () => {
    expect(
      getPrecaturCommercialPendingChanges([
        {
          before: { id: 'a1', pendenciaComercial: TAG, status: 'DUE' },
          after: { id: 'a1', pendenciaComercial: TAG, status: 'APROVADO' },
        },
        { before: { id: 'a2' }, after: { id: 'a2', status: 'DUE' } },
      ]),
    ).toEqual([]);
  });
});

describe('buildPrecaturCommercialPendingMessage', () => {
  it('should tell the closer what is missing when there are details', () => {
    expect(
      buildPrecaturCommercialPendingMessage({
        change: 'added',
        lawyerName: 'Ana Souza',
        details: 'Contrato assinado pelo cedente',
      }),
    ).toBe(
      'o jurídico (Ana Souza) marcou "Pendência comercial" neste negócio. O que falta: Contrato assinado pelo cedente',
    );
  });

  it('should point to the analysis when the lawyer wrote nothing', () => {
    expect(
      buildPrecaturCommercialPendingMessage({
        change: 'added',
        lawyerName: null,
        details: null,
      }),
    ).toContain('Veja com o advogado o que falta');
  });

  it('should say the pending item was solved when the tag is removed', () => {
    expect(
      buildPrecaturCommercialPendingMessage({
        change: 'removed',
        lawyerName: 'Ana Souza',
        details: null,
      }),
    ).toBe(
      'o jurídico (Ana Souza) retirou a "Pendência comercial" deste negócio: a pendência foi resolvida.',
    );
  });
});

describe('toPrecaturCommercialPendingDetails', () => {
  it('should flatten the rich text into one trimmed line', () => {
    expect(
      toPrecaturCommercialPendingDetails(
        { markdown: '## Falta\n\n- **RG** do cedente\n- comprovante  ' },
        400,
      ),
    ).toBe('Falta - RG do cedente - comprovante');
  });

  it('should cut long texts and treat empty as nothing', () => {
    expect(
      toPrecaturCommercialPendingDetails({ markdown: 'x'.repeat(10) }, 5),
    ).toBe('xxxx…');
    expect(
      toPrecaturCommercialPendingDetails({ markdown: '  ' }, 5),
    ).toBeNull();
    expect(toPrecaturCommercialPendingDetails(null, 5)).toBeNull();
  });
});
