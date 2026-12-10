import {
  formatPrecaturPersistedNumberText,
  normalizePrecaturNumberFieldText,
} from '@/precatur-fields/utils/normalizePrecaturNumberFieldText';

describe('formatPrecaturPersistedNumberText', () => {
  it('should open a decimal value with the user radix', () => {
    expect(formatPrecaturPersistedNumberText('1.125', ',')).toBe('1,125');
    expect(formatPrecaturPersistedNumberText('-12.5', ',')).toBe('-12,5');
  });

  it('should keep integers, scientific notation and dot radix as they are', () => {
    expect(formatPrecaturPersistedNumberText('58000', ',')).toBe('58000');
    expect(formatPrecaturPersistedNumberText('1.5e-7', ',')).toBe('1.5e-7');
    expect(formatPrecaturPersistedNumberText('1.125', '.')).toBe('1.125');
  });
});

describe('normalizePrecaturNumberFieldText', () => {
  const normalize = (text: string, persistedText = '1.125', radix = ',') =>
    normalizePrecaturNumberFieldText({ text, persistedText, radix });

  it('should keep a value with 3 decimals when it is edited', () => {
    expect(normalize('2,125')).toBe('2.125');
    expect(normalize('12,345', '12.344')).toBe('12.345');
  });

  it('should keep the persisted value when the field is not changed', () => {
    expect(normalize('1,125')).toBe('1.125');
    expect(normalize('1.5e-7', '1.5e-7')).toBe('1.5e-7');
  });

  it('should read Brazilian thousands and currency', () => {
    expect(normalize('58.000', '')).toBe('58000');
    expect(normalize('R$ 1.234,56', '')).toBe('1234.56');
  });

  it('should keep empty and unreadable text for the original conversion', () => {
    expect(normalize('', '')).toBe('');
    expect(normalize('abc')).toBe('abc');
  });
});
