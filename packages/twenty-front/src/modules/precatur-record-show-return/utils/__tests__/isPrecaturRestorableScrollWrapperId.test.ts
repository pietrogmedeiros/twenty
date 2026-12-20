import { isPrecaturRestorableScrollWrapperId } from '@/precatur-record-show-return/utils/isPrecaturRestorableScrollWrapperId';

describe('isPrecaturRestorableScrollWrapperId', () => {
  it('aceita as áreas roláveis do quadro, da tabela e do calendário', () => {
    expect(
      isPrecaturRestorableScrollWrapperId(
        'scroll-wrapper-scroll-wrapper-record-board-abc',
      ),
    ).toBe(true);
    expect(
      isPrecaturRestorableScrollWrapperId(
        'scroll-wrapper-record-table-scroll-abc',
      ),
    ).toBe(true);
    expect(
      isPrecaturRestorableScrollWrapperId(
        'scroll-wrapper-scroll-wrapper-record-calendar-abc',
      ),
    ).toBe(true);
  });

  it('ignora menus, painel lateral e elementos sem id de ScrollWrapper', () => {
    expect(
      isPrecaturRestorableScrollWrapperId('scroll-wrapper-dropdown-menu-abc'),
    ).toBe(false);
    expect(isPrecaturRestorableScrollWrapperId('record-board-abc')).toBe(false);
    expect(isPrecaturRestorableScrollWrapperId('')).toBe(false);
  });
});
