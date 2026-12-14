import { usePushFocusItemToFocusStack } from '@/ui/utilities/focus/hooks/usePushFocusItemToFocusStack';
import { useRemoveFocusItemFromFocusStackById } from '@/ui/utilities/focus/hooks/useRemoveFocusItemFromFocusStackById';
import { FocusComponentType } from '@/ui/utilities/focus/types/FocusComponentType';
import { useCallback, useEffect, useId } from 'react';

// Um <input>/<textarea> cru precisa avisar o Twenty que a pessoa está digitando.
// Sem isso os atalhos globais sem modificador continuam ligados e engolem a
// tecla: "g" some (é o início de "g + letra" = ir para), a letra seguinte
// navega (ex.: "pagamento" leva para Notas), "/" abre a busca e "@" abre a IA.
// Os campos do próprio Twenty (TextArea, SettingsTextInput) fazem o mesmo.
//
// ATENÇÃO: não usar `autoFocus` no campo. O React descarta o onFocus do foco
// dado durante a montagem, e aí os atalhos continuam ligados. Dar o foco num
// useEffect (ref.current?.focus()), que dispara o onFocus normalmente.
export const usePrecaturTextFieldFocus = (
  componentType:
    | FocusComponentType.TEXT_AREA
    | FocusComponentType.TEXT_INPUT = FocusComponentType.TEXT_INPUT,
) => {
  const focusId = `precatur-text-field-${useId()}`;

  const { pushFocusItemToFocusStack } = usePushFocusItemToFocusStack();
  const { removeFocusItemFromFocusStackById } =
    useRemoveFocusItemFromFocusStackById();

  const handleFocus = useCallback(() => {
    pushFocusItemToFocusStack({
      focusId,
      component: {
        type: componentType,
        instanceId: focusId,
      },
      globalHotkeysConfig: {
        enableGlobalHotkeysConflictingWithKeyboard: false,
      },
    });
  }, [componentType, focusId, pushFocusItemToFocusStack]);

  const releaseFocus = useCallback(() => {
    removeFocusItemFromFocusStackById({ focusId });
  }, [focusId, removeFocusItemFromFocusStackById]);

  // O campo pode sumir com o foco dentro (ex.: salvar a edição com Enter), e
  // aí o navegador não dispara blur: sem isso os atalhos ficariam desligados.
  useEffect(() => releaseFocus, [releaseFocus]);

  return { handleFocus, releaseFocus };
};
