import { objectFilterDropdownAnyFieldSearchIsSelectedComponentState } from '@/object-record/object-filter-dropdown/states/objectFilterDropdownAnyFieldSearchIsSelectedComponentState';
import { objectFilterDropdownSearchInputComponentState } from '@/object-record/object-filter-dropdown/states/objectFilterDropdownSearchInputComponentState';
import { anyFieldFilterValueComponentState } from '@/object-record/record-filter/states/anyFieldFilterValueComponentState';
import { useAtomComponentStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomComponentStateValue';
import { useSetAtomComponentState } from '@/ui/utilities/state/jotai/hooks/useSetAtomComponentState';
import { isNonEmptyString } from '@sniptt/guards';

export const useOpenAnyFieldSearchFilterFromViewBar = () => {
  const setAnyFieldFilterValue = useSetAtomComponentState(
    anyFieldFilterValueComponentState,
  );

  const setObjectFilterDropdownAnyFieldSearchIsSelected =
    useSetAtomComponentState(
      objectFilterDropdownAnyFieldSearchIsSelectedComponentState,
    );

  const objectFilterDropdownSearchInput = useAtomComponentStateValue(
    objectFilterDropdownSearchInputComponentState,
  );

  const openAnyFieldSearchFilterFromViewBar = () => {
    // Precatur: o item mostra "Pesquisar qualquer campo · <texto>", então o
    // texto digitado sempre vira a pesquisa (antes ele se perdia quando batia
    // com o nome de algum campo, como "valor" ou "processo")
    if (isNonEmptyString(objectFilterDropdownSearchInput.trim())) {
      setAnyFieldFilterValue(objectFilterDropdownSearchInput.trim());
    }

    setObjectFilterDropdownAnyFieldSearchIsSelected(true);
  };

  return {
    openAnyFieldSearchFilterFromViewBar,
  };
};
