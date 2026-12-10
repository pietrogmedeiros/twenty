import { styled } from '@linaria/react';
import React from 'react';

import { objectFilterDropdownSearchInputComponentState } from '@/object-record/object-filter-dropdown/states/objectFilterDropdownSearchInputComponentState';

import { DropdownMenuSeparator } from '@/ui/layout/dropdown/components/DropdownMenuSeparator';
import { SelectableList } from '@/ui/layout/selectable-list/components/SelectableList';

import { FILTER_FIELD_LIST_ID } from '@/object-record/object-filter-dropdown/constants/FilterFieldListId';
import { useFilterDropdownSelectableFieldMetadataItems } from '@/object-record/object-filter-dropdown/hooks/useFilterDropdownSelectableFieldMetadataItems';
import { DropdownContent } from '@/ui/layout/dropdown/components/DropdownContent';
import { DropdownMenuSectionLabel } from '@/ui/layout/dropdown/components/DropdownMenuSectionLabel';
import { useAtomComponentState } from '@/ui/utilities/state/jotai/hooks/useAtomComponentState';
import { ViewBarFilterDropdownBottomMenu } from '@/views/components/ViewBarFilterDropdownBottomMenu';
import { ViewBarFilterDropdownFieldSelectMenuItem } from '@/views/components/ViewBarFilterDropdownFieldSelectMenuItem';

import { DropdownMenuHeader } from '@/ui/layout/dropdown/components/DropdownMenuHeader/DropdownMenuHeader';
import { DropdownMenuHeaderLeftComponent } from '@/ui/layout/dropdown/components/DropdownMenuHeader/internal/DropdownMenuHeaderLeftComponent';
import { DropdownMenuItemsContainer } from '@/ui/layout/dropdown/components/DropdownMenuItemsContainer';
import { GenericDropdownContentWidth } from '@/ui/layout/dropdown/constants/GenericDropdownContentWidth';
import { useCloseDropdown } from '@/ui/layout/dropdown/hooks/useCloseDropdown';
import { ScrollWrapper } from '@/ui/utilities/scroll/components/ScrollWrapper';
import { VIEW_BAR_FILTER_BOTTOM_MENU_ITEM_IDS } from '@/views/constants/ViewBarFilterBottomMenuItemIds';
import { ViewBarFilterDropdownIds } from '@/views/constants/ViewBarFilterDropdownIds';
import { selectedItemIdComponentState } from '@/ui/layout/selectable-list/states/selectedItemIdComponentState';
import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';
import { useOpenAnyFieldSearchFilterFromViewBar } from '@/views/hooks/useOpenAnyFieldSearchFilterFromViewBar';
import { useLingui } from '@lingui/react/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { IconX } from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';

export const StyledInput = styled.input`
  background: transparent;
  border: none;
  border-bottom: 1px solid ${themeCssVariables.border.color.light};
  border-radius: 0;
  border-top: none;
  border-top-left-radius: ${themeCssVariables.border.radius.md};
  border-top-right-radius: ${themeCssVariables.border.radius.md};
  color: ${themeCssVariables.font.color.primary};
  font-family: inherit;
  font-size: ${themeCssVariables.font.size.sm};
  font-weight: inherit;
  margin: 0;
  max-width: 100%;
  min-height: 19px;

  outline: none;
  overflow: hidden;
  padding: ${themeCssVariables.spacing[2]};
  text-decoration: none;

  &::placeholder {
    color: ${themeCssVariables.font.color.light};
  }
`;

export const ViewBarFilterDropdownFieldSelectMenu = () => {
  const [objectFilterDropdownSearchInput, setObjectFilterDropdownSearchInput] =
    useAtomComponentState(objectFilterDropdownSearchInputComponentState);

  const {
    selectableHiddenFieldMetadataItems,
    selectableVisibleFieldMetadataItems,
  } = useFilterDropdownSelectableFieldMetadataItems();

  const { closeDropdown } = useCloseDropdown();

  const selectableFieldMetadataItemIds = [
    ...selectableVisibleFieldMetadataItems.map(
      (fieldMetadataItem) => fieldMetadataItem.id,
    ),
    ...selectableHiddenFieldMetadataItems.map(
      (fieldMetadataItem) => fieldMetadataItem.id,
    ),
    VIEW_BAR_FILTER_BOTTOM_MENU_ITEM_IDS.SEARCH,
    VIEW_BAR_FILTER_BOTTOM_MENU_ITEM_IDS.ADVANCED_FILTER,
  ];

  // Precatur: Enter sem nenhum item escolhido pelas setas pesquisa o texto
  // digitado em qualquer campo (antes só funcionava clicando no item). Fica no
  // onKeyDown da caixa, que roda antes dos atalhos da lista: com item
  // escolhido, o evento segue intacto para o Enter do item. Seleção antiga de
  // um item que o texto tirou da lista não conta
  const selectedItemId = useAtomComponentStateValue(
    selectedItemIdComponentState,
    FILTER_FIELD_LIST_ID,
  );

  const { openAnyFieldSearchFilterFromViewBar } =
    useOpenAnyFieldSearchFilterFromViewBar();

  const handleSearchInputKeyDown = (
    event: React.KeyboardEvent<HTMLInputElement>,
  ) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) {
      return;
    }

    const hasListedSelectedItem =
      isNonEmptyString(selectedItemId) &&
      selectableFieldMetadataItemIds.includes(selectedItemId);

    if (
      hasListedSelectedItem ||
      !isNonEmptyString(objectFilterDropdownSearchInput.trim())
    ) {
      return;
    }

    event.preventDefault();
    openAnyFieldSearchFilterFromViewBar();
  };

  const shouldShowSeparator =
    selectableVisibleFieldMetadataItems.length > 0 &&
    selectableHiddenFieldMetadataItems.length > 0;

  const hasSelectableItems =
    selectableVisibleFieldMetadataItems.length > 0 ||
    selectableHiddenFieldMetadataItems.length > 0;

  const shouldShowVisibleFields =
    selectableVisibleFieldMetadataItems.length > 0;
  const shouldShowHiddenFields = selectableHiddenFieldMetadataItems.length > 0;

  const { t } = useLingui();

  return (
    <DropdownContent widthInPixels={GenericDropdownContentWidth.ExtraLarge}>
      <DropdownMenuHeader
        StartComponent={
          <DropdownMenuHeaderLeftComponent
            onClick={() => closeDropdown()}
            Icon={IconX}
          />
        }
      >
        {t`Filter`}
      </DropdownMenuHeader>
      <ScrollWrapper componentInstanceId="view-bar-dropdown-filter-field-select-menu">
        <StyledInput
          value={objectFilterDropdownSearchInput}
          autoFocus
          placeholder={t`Search fields`}
          onChange={(event: React.ChangeEvent<HTMLInputElement>) =>
            setObjectFilterDropdownSearchInput(event.target.value)
          }
          onKeyDown={handleSearchInputKeyDown}
        />
        <SelectableList
          selectableItemIdArray={selectableFieldMetadataItemIds}
          selectableListInstanceId={FILTER_FIELD_LIST_ID}
          focusId={ViewBarFilterDropdownIds.MAIN}
        >
          {shouldShowVisibleFields && (
            <>
              <DropdownMenuSectionLabel label={t`Visible fields`} />
              <DropdownMenuItemsContainer scrollable={false}>
                {selectableVisibleFieldMetadataItems.map(
                  (visibleFieldMetadataItem) => (
                    <ViewBarFilterDropdownFieldSelectMenuItem
                      key={visibleFieldMetadataItem.id}
                      fieldMetadataItemToSelect={visibleFieldMetadataItem}
                    />
                  ),
                )}
              </DropdownMenuItemsContainer>
            </>
          )}
          {shouldShowSeparator && <DropdownMenuSeparator />}
          {shouldShowHiddenFields && (
            <>
              <DropdownMenuSectionLabel label={t`Hidden fields`} />
              <DropdownMenuItemsContainer scrollable={false}>
                {selectableHiddenFieldMetadataItems.map(
                  (hiddenFieldMetadataItem) => (
                    <ViewBarFilterDropdownFieldSelectMenuItem
                      key={hiddenFieldMetadataItem.id}
                      fieldMetadataItemToSelect={hiddenFieldMetadataItem}
                    />
                  ),
                )}
              </DropdownMenuItemsContainer>
            </>
          )}
          {hasSelectableItems && <DropdownMenuSeparator />}
          <ViewBarFilterDropdownBottomMenu />
        </SelectableList>
      </ScrollWrapper>
    </DropdownContent>
  );
};
