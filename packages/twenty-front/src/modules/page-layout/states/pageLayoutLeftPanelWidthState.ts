import { PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS } from '@/page-layout/constants/PageLayoutLeftPanelConstraints';
import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

// Every read site clamps the value with clampPageLayoutLeftPanelWidth, so the
// stored width only has to be a finite number: a width saved under older
// bounds is clamped instead of being reset to the default.
export const pageLayoutLeftPanelWidthState = createAtomState<number>({
  key: 'precaturPageLayoutLeftPanelWidth',
  defaultValue: PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS.default,
  useLocalStorage: true,
  // Read the saved width before the first render so the page does not open at
  // the default width and then jump to the saved one.
  localStorageOptions: { getOnInit: true },
  validateInitFn: (width) =>
    typeof width === 'number' && Number.isFinite(width),
});
