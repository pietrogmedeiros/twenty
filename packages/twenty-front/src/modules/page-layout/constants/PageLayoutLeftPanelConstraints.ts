import { PAGE_LAYOUT_LEFT_PANEL_CONTAINER_WIDTH } from '@/page-layout/constants/PageLayoutLeftPanelContainerWidth';
import { type ResizablePanelConstraints } from '@/ui/layout/resizable-panel/types/ResizablePanelConstraints';

// Width of the pinned left panel (the fields column) on record pages.
// It used to be fixed at PAGE_LAYOUT_LEFT_PANEL_CONTAINER_WIDTH; users can now
// drag the divider and the browser remembers their choice. The old fixed width
// is kept as the floor.
export const PAGE_LAYOUT_LEFT_PANEL_CONSTRAINTS: ResizablePanelConstraints = {
  min: PAGE_LAYOUT_LEFT_PANEL_CONTAINER_WIDTH,
  max: 720,
  default: 460,
};
