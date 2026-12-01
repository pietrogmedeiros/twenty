import { formatPrecaturMigracaoBytes } from '@/precatur-migracao/utils/formatPrecaturMigracaoBytes';

describe('formatPrecaturMigracaoBytes', () => {
  it('should format sizes with the closest unit', () => {
    expect(formatPrecaturMigracaoBytes(0)).toBe('0 B');
    expect(formatPrecaturMigracaoBytes(512)).toBe('512 B');
    expect(formatPrecaturMigracaoBytes(1536)).toBe('1,5 KB');
    expect(formatPrecaturMigracaoBytes(80 * 1024 ** 3)).toBe('80 GB');
  });
});
