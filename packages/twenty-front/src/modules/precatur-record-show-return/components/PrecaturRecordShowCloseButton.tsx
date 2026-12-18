import { isLayoutCustomizationModeEnabledState } from '@/layout-customization/states/isLayoutCustomizationModeEnabledState';
import { PrecaturRecordShowCloseHotkeyEffect } from '@/precatur-record-show-return/components/PrecaturRecordShowCloseHotkeyEffect';
import { usePrecaturCloseRecordShowPage } from '@/precatur-record-show-return/hooks/usePrecaturCloseRecordShowPage';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { IconX } from 'twenty-ui/icon';
import { LightIconButton } from 'twenty-ui/input';

// "X" do card aberto em tela cheia a partir de uma lista: volta para ela, como
// o fechar do card no Bitrix. Esc faz o mesmo quando nenhum campo está em edição.
export const PrecaturRecordShowCloseButton = () => {
  const { canCloseRecordShowPage, closeRecordShowPage } =
    usePrecaturCloseRecordShowPage();
  const isLayoutCustomizationModeEnabled = useAtomStateValue(
    isLayoutCustomizationModeEnabledState,
  );

  if (!canCloseRecordShowPage || isLayoutCustomizationModeEnabled) {
    return null;
  }

  return (
    <>
      <PrecaturRecordShowCloseHotkeyEffect onClose={closeRecordShowPage} />
      <LightIconButton
        Icon={IconX}
        size="small"
        accent="tertiary"
        title="Fechar e voltar (Esc)"
        aria-label="Fechar e voltar"
        testId="precatur-record-show-close"
        onClick={closeRecordShowPage}
      />
    </>
  );
};
