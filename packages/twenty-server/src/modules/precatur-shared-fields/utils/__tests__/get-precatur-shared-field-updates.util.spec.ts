import { PRECATUR_SHARED_FIELD_PAIRS } from 'src/modules/precatur-shared-fields/constants/precatur-shared-fields.constants';
import {
  getPrecaturSharedFieldUpdates,
  type PrecaturSharedFieldAllowedValues,
  type PrecaturSharedFieldSyncMode,
} from 'src/modules/precatur-shared-fields/utils/get-precatur-shared-field-updates.util';

const SPHERES = new Set(['MUNICIPAL', 'ESTADUAL', 'FEDERAL']);
const ALLOWED: PrecaturSharedFieldAllowedValues = {
  deal: new Map([['tags', SPHERES]]),
  analysis: new Map([['esfera', SPHERES]]),
};

const fees = (amountMicros: number | string | null) => ({
  amountMicros,
  currencyCode: 'BRL',
});

const run = (
  deal: Record<string, unknown>,
  analysis: Record<string, unknown>,
  mode: PrecaturSharedFieldSyncMode,
  changedFieldNames?: string[],
  allowedValues: PrecaturSharedFieldAllowedValues = ALLOWED,
) => {
  const { dealUpdate, analysisUpdate } = getPrecaturSharedFieldUpdates({
    deal,
    analysis,
    pairs: PRECATUR_SHARED_FIELD_PAIRS,
    mode,
    allowedValues,
    changedFieldNames: changedFieldNames
      ? new Set(changedFieldNames)
      : undefined,
  });

  return { dealUpdate, analysisUpdate };
};

describe('getPrecaturSharedFieldUpdates', () => {
  it('should keep the target and warn when no option of the source exists there', () => {
    const allowed: PrecaturSharedFieldAllowedValues = {
      deal: new Map([['tags', new Set([...SPHERES, 'SO_NO_NEGOCIO'])]]),
      analysis: new Map([['esfera', SPHERES]]),
    };

    expect(
      getPrecaturSharedFieldUpdates({
        deal: { tags: ['SO_NO_NEGOCIO'] },
        analysis: { esfera: ['FEDERAL'] },
        pairs: PRECATUR_SHARED_FIELD_PAIRS,
        mode: 'dealToAnalysis',
        allowedValues: allowed,
        changedFieldNames: new Set(['tags']),
      }),
    ).toEqual({
      dealUpdate: {},
      analysisUpdate: {},
      warnings: ['tags → esfera: nenhuma opção existe no destino'],
    });
  });

  it('should still copy a real clearing (empty source) to the other side', () => {
    expect(
      run({ tags: null }, { esfera: ['FEDERAL'] }, 'dealToAnalysis', ['tags'])
        .analysisUpdate,
    ).toEqual({ esfera: null });
  });

  it('should copy what the person changed on the deal to the analysis', () => {
    expect(
      run(
        { tags: ['ESTADUAL'], analiseHonorariosValor: fees(5_000_000) },
        { esfera: null, honorariosContratuaisValor: fees(null) },
        'dealToAnalysis',
        ['tags'],
      ),
    ).toEqual({
      dealUpdate: {},
      // Os honorários não mudaram nesse evento: ficam como estão
      analysisUpdate: { esfera: ['ESTADUAL'] },
    });
  });

  it('should copy what the person changed on the analysis to the deal, clearing included', () => {
    expect(
      run(
        { tags: ['MUNICIPAL'], analiseHonorariosValor: fees('5000000') },
        { esfera: [], honorariosContratuaisValor: fees(7_000_000) },
        'analysisToDeal',
        ['esfera', 'honorariosContratuaisValor'],
      ),
    ).toEqual({
      dealUpdate: {
        tags: null,
        analiseHonorariosValor: fees(7_000_000),
      },
      analysisUpdate: {},
    });
  });

  it('should write nothing when both sides already match (no loop)', () => {
    expect(
      run(
        { tags: ['FEDERAL'], analiseHonorariosValor: fees('5000000') },
        { esfera: ['FEDERAL'], honorariosContratuaisValor: fees(5_000_000) },
        'analysisToDeal',
      ),
    ).toEqual({ dealUpdate: {}, analysisUpdate: {} });
    expect(
      run(
        { tags: null, analiseHonorariosValor: { amountMicros: null } },
        { esfera: [], honorariosContratuaisValor: fees(null) },
        'dealToAnalysis',
      ),
    ).toEqual({ dealUpdate: {}, analysisUpdate: {} });
  });

  it('should fill the empty side when an analysis becomes the latest one', () => {
    expect(
      run(
        { tags: ['ESTADUAL'], analiseHonorariosValor: fees(null) },
        { esfera: null, honorariosContratuaisValor: fees(9_000_000) },
        'preferAnalysis',
      ),
    ).toEqual({
      dealUpdate: { analiseHonorariosValor: fees(9_000_000) },
      analysisUpdate: { esfera: ['ESTADUAL'] },
    });
  });

  it('should let the analysis win when both are filled and differ (it comes from the calculator)', () => {
    expect(
      run(
        { tags: ['ESTADUAL'], analiseHonorariosValor: fees(1_000_000) },
        { esfera: ['FEDERAL'], honorariosContratuaisValor: fees(9_000_000) },
        'preferAnalysis',
      ),
    ).toEqual({
      dealUpdate: {
        tags: ['FEDERAL'],
        analiseHonorariosValor: fees(9_000_000),
      },
      analysisUpdate: {},
    });
  });

  it('should let the deal win when the latest analysis changed because another left', () => {
    expect(
      run(
        { tags: ['ESTADUAL'], analiseHonorariosValor: fees(null) },
        { esfera: ['FEDERAL'], honorariosContratuaisValor: fees(9_000_000) },
        'preferDeal',
      ),
    ).toEqual({
      dealUpdate: { analiseHonorariosValor: fees(9_000_000) },
      analysisUpdate: { esfera: ['ESTADUAL'] },
    });
  });

  it('should only copy options the target has and keep the ones the source cannot hold', () => {
    const allowed: PrecaturSharedFieldAllowedValues = {
      deal: new Map([['tags', new Set([...SPHERES, 'SO_NO_NEGOCIO'])]]),
      analysis: new Map([['esfera', SPHERES]]),
    };

    // Negócio → análise: a opção que a análise não tem não é copiada
    expect(
      run(
        { tags: ['SO_NO_NEGOCIO', 'MUNICIPAL'] },
        { esfera: ['MUNICIPAL'] },
        'dealToAnalysis',
        ['tags'],
        allowed,
      ),
    ).toEqual({ dealUpdate: {}, analysisUpdate: {} });

    // Análise → negócio: a opção que só o negócio tem continua lá
    expect(
      run(
        { tags: ['SO_NO_NEGOCIO', 'MUNICIPAL'] },
        { esfera: ['ESTADUAL'] },
        'analysisToDeal',
        ['esfera'],
        allowed,
      ),
    ).toEqual({
      dealUpdate: { tags: ['ESTADUAL', 'SO_NO_NEGOCIO'] },
      analysisUpdate: {},
    });
  });

  it('should ignore the currency code when there is no amount and default to BRL', () => {
    expect(
      run(
        { analiseHonorariosValor: { amountMicros: null, currencyCode: '' } },
        { honorariosContratuaisValor: { amountMicros: '2500000' } },
        'analysisToDeal',
        ['honorariosContratuaisValor'],
        { deal: new Map(), analysis: new Map() },
      ),
    ).toEqual({
      dealUpdate: { analiseHonorariosValor: fees(2_500_000) },
      analysisUpdate: {},
    });
  });
});
