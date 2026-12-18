import { usePrecaturCloseRecordShowPage } from '@/precatur-record-show-return/hooks/usePrecaturCloseRecordShowPage';
import { PageFocusId } from '@/types/PageFocusId';
import { useHotkeysOnFocusedElement } from '@/ui/utilities/hotkey/hooks/useHotkeysOnFocusedElement';
import { Key } from 'ts-key-enum';
import { IconX } from 'twenty-ui/icon';
import { LightIconButton } from 'twenty-ui/input';

// "X" do card aberto em tela cheia: volta para a lista de onde o usuário veio,
// como o fechar do card no Bitrix. Esc faz o mesmo quando nenhum campo está em edição.
export const PrecaturRecordShowCloseButton = () => {
  const { canCloseRecordShowPage, closeRecordShowPage } =
    usePrecaturCloseRecordShowPage();

  useHotkeysOnFocusedElement({
    keys: [Key.Escape],
    callback: closeRecordShowPage,
    focusId: PageFocusId.RecordShowPage,
    dependencies: [closeRecordShowPage],
  });

  if (!canCloseRecordShowPage) {
    return null;
  }

  return (
    <LightIconButton
      Icon={IconX}
      size="small"
      accent="tertiary"
      title="Fechar e voltar (Esc)"
      aria-label="Fechar e voltar"
      testId="precatur-record-show-close"
      onClick={closeRecordShowPage}
    />
  );
};
