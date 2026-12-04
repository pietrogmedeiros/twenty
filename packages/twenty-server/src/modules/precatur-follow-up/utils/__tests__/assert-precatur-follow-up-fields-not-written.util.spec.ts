import { assertPrecaturFollowUpFieldsNotWritten } from 'src/modules/precatur-follow-up/utils/assert-precatur-follow-up-fields-not-written.util';

describe('assertPrecaturFollowUpFieldsNotWritten', () => {
  it('should allow pausing and resuming the sequence', () => {
    expect(() =>
      assertPrecaturFollowUpFieldsNotWritten([
        { followUpStatus: 'PAUSADO' },
        { followUpStatus: 'ATIVO', telefone: '11 90000-0000' },
      ]),
    ).not.toThrow();
  });

  it('should refuse resetting the counter or the next send date', () => {
    expect(() =>
      assertPrecaturFollowUpFieldsNotWritten([{ followUpEnviados: 0 }]),
    ).toThrow();
    expect(() =>
      assertPrecaturFollowUpFieldsNotWritten([
        { followUpProximoEm: '2026-01-01T00:00:00.000Z' },
      ]),
    ).toThrow();
  });

  it('should refuse statuses set only by the system', () => {
    expect(() =>
      assertPrecaturFollowUpFieldsNotWritten([{ followUpStatus: 'CONCLUIDO' }]),
    ).toThrow();
  });
});
