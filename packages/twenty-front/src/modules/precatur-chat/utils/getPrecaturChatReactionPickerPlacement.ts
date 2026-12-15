// Altura do seletor de reação (botões de 28px + borda e respiro)
export const PRECATUR_CHAT_REACTION_PICKER_HEIGHT_IN_PX = 40;

export type PrecaturChatReactionPickerPlacement = 'above' | 'below';

const isScrollable = (element: HTMLElement) => {
  const { overflowY } = window.getComputedStyle(element);

  return overflowY === 'auto' || overflowY === 'scroll';
};

// O seletor abre acima da barra de ações. Nas mensagens do topo da lista
// (ex.: as primeiras do dia) não cabe: a lista rolável corta o que passa da
// borda, e a parte cortada não segura o mouse — o seletor fechava sozinho.
// Aí abre para baixo.
export const getPrecaturChatReactionPickerPlacement = (
  anchor: HTMLElement,
): PrecaturChatReactionPickerPlacement => {
  let container = anchor.parentElement;

  while (container !== null && !isScrollable(container)) {
    container = container.parentElement;
  }

  const visibleTop =
    container?.getBoundingClientRect().top ?? Number.NEGATIVE_INFINITY;
  const spaceAbove =
    anchor.getBoundingClientRect().top - Math.max(visibleTop, 0);

  return spaceAbove >= PRECATUR_CHAT_REACTION_PICKER_HEIGHT_IN_PX
    ? 'above'
    : 'below';
};
