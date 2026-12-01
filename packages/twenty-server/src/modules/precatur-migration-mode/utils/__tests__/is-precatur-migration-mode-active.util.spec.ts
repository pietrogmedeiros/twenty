import { isPrecaturMigrationModeActive } from 'src/modules/precatur-migration-mode/utils/is-precatur-migration-mode-active.util';

const NOW = new Date('2026-12-02T23:00:00.000Z');

describe('isPrecaturMigrationModeActive', () => {
  it('should be active while the deadline is in the future', () => {
    expect(
      isPrecaturMigrationModeActive(
        { ativoAte: '2026-12-02T23:30:00.000Z' },
        NOW,
      ),
    ).toBe(true);
  });

  it('should turn off by itself once the deadline passes', () => {
    expect(
      isPrecaturMigrationModeActive(
        { ativoAte: '2026-12-02T22:59:59.000Z' },
        NOW,
      ),
    ).toBe(false);
  });

  it('should be off when the setting is missing or malformed', () => {
    expect(isPrecaturMigrationModeActive(undefined, NOW)).toBe(false);
    expect(isPrecaturMigrationModeActive(null, NOW)).toBe(false);
    expect(isPrecaturMigrationModeActive('sim', NOW)).toBe(false);
    expect(isPrecaturMigrationModeActive({ ativoAte: 'amanhã' }, NOW)).toBe(
      false,
    );
    expect(isPrecaturMigrationModeActive({ ativo: true }, NOW)).toBe(false);
  });
});
