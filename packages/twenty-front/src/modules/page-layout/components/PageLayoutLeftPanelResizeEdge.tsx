import { styled } from '@linaria/react';
import { type RefObject, useEffect, useState } from 'react';

import { tableWidthResizeIsActiveState } from '@/object-record/record-table/states/tableWidthResizeIsActivedState';
import { PageLayoutLeftPanelWidthEffect } from '@/page-layout/components/PageLayoutLeftPanelWidthEffect';
import { PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS } from '@/page-layout/constants/PageLayoutLeftPanelConstraints';
import { PAGE_LAYOUT_LEFT_PANEL_WIDTH_CSS_VARIABLE } from '@/page-layout/constants/PageLayoutLeftPanelWidthCssVariable';
import { pageLayoutLeftPanelWidthState } from '@/page-layout/states/pageLayoutLeftPanelWidthState';
import { clampPageLayoutLeftPanelWidth } from '@/page-layout/utils/clampPageLayoutLeftPanelWidth';
import { ResizablePanelEdge } from '@/ui/layout/resizable-panel/components/ResizablePanelEdge';
import { RESIZE_EDGE_WIDTH_PX } from '@/ui/layout/resizable-panel/constants/ResizeEdgeWidthPx';
import { useAtomState } from '@/ui/utilities/state/jotai/hooks/useAtomState';
import { useSetAtomState } from '@/ui/utilities/state/jotai/hooks/useSetAtomState';

// Zero-width anchor for the resize edge. It is absolutely positioned so it
// does not take a row in the panel's grid. It sits half an edge to the right
// of the border, so the grab area starts at the border and lies over the right
// column's padding instead of over the fields' scrollbar. z-index 2 keeps it
// above the page layout edit-mode grid overlay.
const StyledResizeEdgeContainer = styled.div`
  bottom: 0;
  position: absolute;
  right: -${RESIZE_EDGE_WIDTH_PX / 2}px;
  top: 0;
  width: 0;
  z-index: 2;

  @media print {
    display: none;
  }
`;

type PageLayoutLeftPanelResizeEdgeProps = {
  panelRef: RefObject<HTMLDivElement | null>;
};

export const PageLayoutLeftPanelResizeEdge = ({
  panelRef,
}: PageLayoutLeftPanelResizeEdgeProps) => {
  const [pageLayoutLeftPanelWidth, setPageLayoutLeftPanelWidth] = useAtomState(
    pageLayoutLeftPanelWidthState,
  );
  const setTableWidthResizeIsActive = useSetAtomState(
    tableWidthResizeIsActiveState,
  );

  // On narrow screens the CSS caps the panel below the saved width, and the
  // cap moves when the window or the side panel changes size. The drag must
  // start from the width on screen, otherwise its first pixels do nothing or
  // the panel jumps, so the rendered width is tracked continuously.
  const [renderedWidth, setRenderedWidth] = useState<number | null>(null);

  useEffect(() => {
    const panelElement = panelRef.current;

    if (panelElement === null || typeof ResizeObserver === 'undefined') {
      return;
    }

    const resizeObserver = new ResizeObserver((entries) => {
      const panelWidth = entries[0]?.borderBoxSize?.[0]?.inlineSize;

      setRenderedWidth(
        panelWidth === undefined ? null : Math.round(panelWidth),
      );
    });

    resizeObserver.observe(panelElement);

    return () => resizeObserver.disconnect();
  }, [panelRef]);

  // Record tables stop fitting their width while a panel is being dragged.
  // If this panel unmounts mid-drag (navigation, record deleted), the mouseup
  // never reaches it, so the flag is restored when the drag ends or, if it
  // never ends, when the panel unmounts.
  const [isDragging, setIsDragging] = useState(false);

  useEffect(() => {
    if (!isDragging) {
      return;
    }

    setTableWidthResizeIsActive(false);

    return () => setTableWidthResizeIsActive(true);
  }, [isDragging, setTableWidthResizeIsActive]);

  const handleResizeStart = () => {
    setIsDragging(true);
  };

  const handleWidthChange = (width: number) => {
    const clampedWidth = clampPageLayoutLeftPanelWidth(width);

    // Set the variable here too: if the drag ends on the saved width the
    // state does not change and the width effect does not run again.
    document.documentElement.style.setProperty(
      PAGE_LAYOUT_LEFT_PANEL_WIDTH_CSS_VARIABLE,
      `${clampedWidth}px`,
    );
    setPageLayoutLeftPanelWidth(clampedWidth);
    setIsDragging(false);
  };

  // The panel cannot be collapsed: a click without dragging does nothing.
  const handleCollapse = () => {};

  return (
    <StyledResizeEdgeContainer>
      <PageLayoutLeftPanelWidthEffect />
      <ResizablePanelEdge
        side="right"
        constraints={PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS}
        currentWidth={
          renderedWidth ??
          clampPageLayoutLeftPanelWidth(pageLayoutLeftPanelWidth)
        }
        onWidthChange={handleWidthChange}
        onCollapse={handleCollapse}
        cssVariableName={PAGE_LAYOUT_LEFT_PANEL_WIDTH_CSS_VARIABLE}
        onResizeStart={handleResizeStart}
      />
    </StyledResizeEdgeContainer>
  );
};
