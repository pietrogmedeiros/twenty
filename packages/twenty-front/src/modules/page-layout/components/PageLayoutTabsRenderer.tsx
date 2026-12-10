import { PageLayoutWidgetDndProvider } from '@/page-layout/components/dnd/PageLayoutWidgetDndProvider';
import { PageLayoutLeftPanel } from '@/page-layout/components/PageLayoutLeftPanel';
import { PageLayoutTabList } from '@/page-layout/components/PageLayoutTabList';
import { PageLayoutTabListEffect } from '@/page-layout/components/PageLayoutTabListEffect';
import { PAGE_LAYOUT_LEFT_PANEL_MAX_SHARE_OF_PAGE } from '@/page-layout/constants/PageLayoutLeftPanelMaxShareOfPage';
import { PAGE_LAYOUT_LEFT_PANEL_WIDTH_CSS_VARIABLE } from '@/page-layout/constants/PageLayoutLeftPanelWidthCssVariable';
import { useCurrentPageLayoutOrThrow } from '@/page-layout/hooks/useCurrentPageLayoutOrThrow';
import { useIsPageLayoutInEditMode } from '@/page-layout/hooks/useIsPageLayoutInEditMode';
import { usePageLayoutAddTabStrategy } from '@/page-layout/hooks/usePageLayoutAddTabStrategy';
import { usePageLayoutRenderableTabs } from '@/page-layout/hooks/usePageLayoutRenderableTabs';
import { PageLayoutMainContent } from '@/page-layout/PageLayoutMainContent';
import { pageLayoutLeftPanelWidthState } from '@/page-layout/states/pageLayoutLeftPanelWidthState';
import { clampPageLayoutLeftPanelWidth } from '@/page-layout/utils/clampPageLayoutLeftPanelWidth';
import { getScrollWrapperInstanceIdFromPageLayoutId } from '@/page-layout/utils/getScrollWrapperInstanceIdFromPageLayoutId';
import { getTabListInstanceIdFromPageLayoutAndRecord } from '@/page-layout/utils/getTabListInstanceIdFromPageLayoutAndRecord';
import { shouldEnableTabEditingFeatures } from '@/page-layout/utils/shouldEnableTabEditingFeatures';
import { sortTabsByPosition } from '@/page-layout/utils/sortTabsByPosition';
import { useLayoutRenderingContext } from '@/ui/layout/contexts/LayoutRenderingContext';
import { activeTabIdComponentState } from '@/ui/layout/tab-list/states/activeTabIdComponentState';
import { ScrollWrapper } from '@/ui/utilities/scroll/components/ScrollWrapper';
import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { styled } from '@linaria/react';
import { isDefined } from 'twenty-shared/utils';

// The pinned panel width is read from a CSS variable so dragging the divider
// resizes it without re-rendering the page. The saved width is the fallback,
// so the first paint already uses it before the variable is set.
const StyledContainer = styled.div<{
  hasPinnedTab: boolean;
  leftPanelWidth: number;
}>`
  display: grid;
  grid-template-columns: ${({ hasPinnedTab, leftPanelWidth }) =>
    hasPinnedTab
      ? `min(var(${PAGE_LAYOUT_LEFT_PANEL_WIDTH_CSS_VARIABLE}, ${leftPanelWidth}px), ${PAGE_LAYOUT_LEFT_PANEL_MAX_SHARE_OF_PAGE}) 1fr`
      : '1fr'};
  grid-template-rows: minmax(0, 1fr);
  height: 100%;
  width: 100%;

  @media print {
    display: block;
    height: auto;
    width: 100%;
  }
`;

const StyledTabsAndDashboardContainer = styled.div`
  display: flex;
  flex-direction: column;
  overflow: hidden;

  @media print {
    display: block;
    overflow: visible;

    .page-layout-tab-list-print-hidden {
      display: none;
    }
  }
`;

const StyledScrollWrapperContainer = styled.div`
  flex: 1;
  min-height: 0;

  @media print {
    min-height: auto;

    .page-layout-scroll-wrapper {
      height: auto;
      overflow: visible;
    }
  }
`;

export const PageLayoutTabsRenderer = () => {
  const { currentPageLayout } = useCurrentPageLayoutOrThrow();

  const { isInSidePanel, layoutType, targetRecordIdentifier } =
    useLayoutRenderingContext();

  const isPageLayoutInEditMode = useIsPageLayoutInEditMode();

  const activeTabId = useAtomComponentStateValue(activeTabIdComponentState);

  const leftPanelWidth = clampPageLayoutLeftPanelWidth(
    useAtomStateValue(pageLayoutLeftPanelWidthState),
  );

  const tabListInstanceId = getTabListInstanceIdFromPageLayoutAndRecord({
    pageLayoutId: currentPageLayout.id,
    layoutType,
    targetRecordIdentifier,
  });

  const addTabStrategy = usePageLayoutAddTabStrategy({
    pageLayoutId: currentPageLayout.id,
    tabListInstanceId,
  });

  const canEnableTabEditing =
    isPageLayoutInEditMode &&
    shouldEnableTabEditingFeatures(currentPageLayout.type);

  const { tabsToRenderInTabList, pinnedLeftTab } =
    usePageLayoutRenderableTabs();

  const sortedTabs = sortTabsByPosition(tabsToRenderInTabList);

  const activeTabExistsInCurrentPageLayout = currentPageLayout.tabs.some(
    (tab) => tab.id === activeTabId,
  );

  return (
    <PageLayoutWidgetDndProvider>
      <StyledContainer
        hasPinnedTab={isDefined(pinnedLeftTab)}
        leftPanelWidth={leftPanelWidth}
      >
        {isDefined(pinnedLeftTab) && (
          <PageLayoutLeftPanel pinnedLeftTabId={pinnedLeftTab.id} />
        )}

        <StyledTabsAndDashboardContainer>
          <PageLayoutTabListEffect
            tabs={sortedTabs}
            componentInstanceId={tabListInstanceId}
            defaultTabToFocusOnMobileAndSidePanelId={
              currentPageLayout.defaultTabToFocusOnMobileAndSidePanelId ??
              undefined
            }
          />
          {(sortedTabs.length > 1 || isPageLayoutInEditMode) && (
            <PageLayoutTabList
              className="page-layout-tab-list-print-hidden"
              tabs={sortedTabs}
              behaveAsLinks={!isInSidePanel && !isPageLayoutInEditMode}
              isInSidePanel={isInSidePanel}
              componentInstanceId={tabListInstanceId}
              addTabStrategy={addTabStrategy}
              isReorderEnabled={canEnableTabEditing}
              pageLayoutType={currentPageLayout.type}
            />
          )}

          <StyledScrollWrapperContainer>
            <ScrollWrapper
              className="page-layout-scroll-wrapper"
              componentInstanceId={getScrollWrapperInstanceIdFromPageLayoutId(
                currentPageLayout.id,
              )}
              defaultEnableXScroll={false}
            >
              {isDefined(activeTabId) && activeTabExistsInCurrentPageLayout && (
                <PageLayoutMainContent tabId={activeTabId} />
              )}
            </ScrollWrapper>
          </StyledScrollWrapperContainer>
        </StyledTabsAndDashboardContainer>
      </StyledContainer>
    </PageLayoutWidgetDndProvider>
  );
};
