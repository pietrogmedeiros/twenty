import { useSidePanelMenu } from '@/side-panel/hooks/useSidePanelMenu';
import { isSidePanelOpenedState } from '@/side-panel/states/isSidePanelOpenedState';
import { PageFocusId } from '@/types/PageFocusId';
import { useHotkeysOnFocusedElement } from '@/ui/utilities/hotkey/hooks/useHotkeysOnFocusedElement';
import { useStore } from 'jotai';
import { Key } from 'ts-key-enum';

// Esc no card em tela cheia. Só existe quando há volta (montado pelo botão X).
// - não vale dentro de campo de texto/editor: o Esc de quem está digitando
//   (cancelar a edição de uma mensagem do chat etc.) não sai da página;
// - com o painel lateral aberto (Ctrl+K, registro ligado), fecha só o painel;
// - só segura o evento quando age.
export const PrecaturRecordShowCloseHotkeyEffect = ({
  onClose,
}: {
  onClose: () => void;
}) => {
  const store = useStore();
  const { closeSidePanelMenu } = useSidePanelMenu();

  useHotkeysOnFocusedElement({
    keys: [Key.Escape],
    callback: (keyboardEvent) => {
      if (keyboardEvent.defaultPrevented) {
        return;
      }

      keyboardEvent.preventDefault();
      keyboardEvent.stopPropagation();

      if (store.get(isSidePanelOpenedState.atom)) {
        closeSidePanelMenu();
        return;
      }

      onClose();
    },
    focusId: PageFocusId.RecordShowPage,
    dependencies: [closeSidePanelMenu, onClose, store],
    options: {
      enableOnFormTags: false,
      enableOnContentEditable: false,
      preventDefault: false,
    },
  });

  return null;
};
