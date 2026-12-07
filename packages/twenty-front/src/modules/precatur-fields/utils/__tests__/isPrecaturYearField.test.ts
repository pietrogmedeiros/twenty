import { isPrecaturYearField } from '@/precatur-fields/utils/isPrecaturYearField';

describe('isPrecaturYearField', () => {
  it('should recognize the year fields', () => {
    expect(isPrecaturYearField('anoOrcamentario')).toBe(true);
    expect(isPrecaturYearField('previsaoPagamentoAno')).toBe(true);
    expect(isPrecaturYearField('exercicioPagamento')).toBe(true);
  });

  it('should leave the other number fields alone', () => {
    expect(isPrecaturYearField('desagioAplicado')).toBe(false);
  });
});
