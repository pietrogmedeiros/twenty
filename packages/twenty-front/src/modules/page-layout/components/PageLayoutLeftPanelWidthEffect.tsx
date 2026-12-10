import { useEffect } from 'react';

import { PAGE_LAYOUT_LEFT_PANEL_WIDTH_CSS_VARIABLE } from '@/page-layout/constants/PageLayoutLeftPanelWidthCssVariable';
import { pageLayoutLeftPanelWidthState } from '@/page-layout/states/pageLayoutLeftPanelWidthState';
import { clampPageLayoutLeftPanelWidth } from '@/page-layout/utils/clampPageLayoutLeftPanelWidth';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';

// The resize edge writes the CSS variable directly while dragging; this keeps
// it in sync with the saved width the rest of the time.
export const PageLayoutLeftPanelWidthEffect = () => {
  const pageLayoutLeftPanelWidth = useAtomStateValue(
    pageLayoutLeftPanelWidthState,
  );

  useEffect(() => {
    document.documentElement.style.setProperty(
      PAGE_LAYOUT_LEFT_PANEL_WIDTH_CSS_VARIABLE,
      `${clampPageLayoutLeftPanelWidth(pageLayoutLeftPanelWidth)}px`,
    );
  }, [pageLayoutLeftPanelWidth]);

  return null;
};
