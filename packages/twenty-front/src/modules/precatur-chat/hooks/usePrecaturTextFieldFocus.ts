import { usePushFocusItemToFocusStack } from '@/ui/utilities/focus/hooks/usePushFocusItemToFocusStack';
import { useRemoveFocusItemFromFocusStackById } from '@/ui/utilities/focus/hooks/useRemoveFocusItemFromFocusStackById';
import { FocusComponentType } from '@/ui/utilities/focus/types/FocusComponentType';
import { type RefObject, useCallback, useEffect, useId } from 'react';
import { isDefined } from 'twenty-shared/utils';

type UsePrecaturTextFieldFocusOptions = {
  componentType?: FocusComponentType.TEXT_AREA | FocusComponentType.TEXT_INPUT;
  // Ref do campo: com ela o hook também cobre o campo que já nasce focado
  fieldRef?: RefObject<HTMLElement | null>;
  // Foca o campo ao montar. Use isto, NUNCA `autoFocus`: o React descarta o
  // onFocus do autoFocus e os atalhos continuariam ligados.
  focusOnMount?: boolean;
};

// Um <input>/<textarea> cru precisa avisar o Twenty que a pessoa está digitando.
// Sem isso os atalhos globais sem modificador continuam ligados e engolem a
// tecla: "g" some (é o início de "g + letra" = ir para), a letra seguinte
// navega (ex.: "pagamento" leva para Notas), "/" abre a busca e "@" abre a IA.
// Os campos do próprio Twenty (TextArea, SettingsTextInput) fazem o mesmo.
export const usePrecaturTextFieldFocus = ({
  componentType = FocusComponentType.TEXT_INPUT,
  fieldRef,
  focusOnMount = false,
}: UsePrecaturTextFieldFocusOptions = {}) => {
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

  useEffect(() => {
    const field = fieldRef?.current;

    if (focusOnMount) {
      field?.focus();
    }

    // Campo já focado ao montar: o onFocus não rodou (foco dado na montagem)
    // ou o item saiu na desmontagem dupla do StrictMode, em modo dev
    if (isDefined(field) && document.activeElement === field) {
      handleFocus();
    }

    // O campo pode sumir com o foco dentro (ex.: salvar a edição com Enter), e
    // aí o navegador não dispara blur: sem isso os atalhos ficariam desligados
    return releaseFocus;
  }, [fieldRef, focusOnMount, handleFocus, releaseFocus]);

  return { handleFocus, releaseFocus };
};
