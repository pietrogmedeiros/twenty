import { PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS } from '@/page-layout/constants/PageLayoutLeftPanelConstraints';
import { clampPageLayoutLeftPanelWidth } from '@/page-layout/utils/clampPageLayoutLeftPanelWidth';

describe('clampPageLayoutLeftPanelWidth', () => {
  it('keeps a width inside the bounds', () => {
    expect(clampPageLayoutLeftPanelWidth(500)).toBe(500);
  });

  it('rounds fractional widths', () => {
    expect(clampPageLayoutLeftPanelWidth(500.6)).toBe(501);
  });

  it('raises a width below the minimum', () => {
    expect(clampPageLayoutLeftPanelWidth(100)).toBe(
      PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS.min,
    );
  });

  it('lowers a width above the maximum', () => {
    expect(clampPageLayoutLeftPanelWidth(5000)).toBe(
      PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS.max,
    );
  });

  it.each([NaN, Infinity, -Infinity, '460', null, undefined, {}])(
    'falls back to the default for %p',
    (value) => {
      expect(clampPageLayoutLeftPanelWidth(value)).toBe(
        PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS.default,
      );
    },
  );
});
