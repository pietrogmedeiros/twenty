import { PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS } from '@/page-layout/constants/PageLayoutLeftPanelConstraints';

// The width comes from localStorage, so anything can be in there: fall back to
// the default when it is not a usable number and keep it inside the bounds.
export const clampPageLayoutLeftPanelWidth = (width: unknown): number => {
  if (typeof width !== 'number' || !Number.isFinite(width)) {
    return PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS.default;
  }

  return Math.min(
    PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS.max,
    Math.max(PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS.min, Math.round(width)),
  );
};
