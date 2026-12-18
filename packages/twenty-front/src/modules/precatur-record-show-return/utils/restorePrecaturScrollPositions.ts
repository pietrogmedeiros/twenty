import { PRECATUR_SCROLL_RESTORE_DURATION_MS } from '@/precatur-record-show-return/constants/PrecaturScrollRestoreDurationMs';
import { type PrecaturScrollPositions } from '@/precatur-record-show-return/types/PrecaturScrollPositions';

const USER_INTERACTION_EVENTS = [
  'wheel',
  'pointerdown',
  'keydown',
  'touchstart',
] as const;

// Reaplica a rolagem guardada até o tempo acabar ou o usuário mexer na tela.
// Devolve a função que interrompe.
export const restorePrecaturScrollPositions = (
  scrollPositions: PrecaturScrollPositions,
) => {
  const entries = Object.entries(scrollPositions).filter(
    ([, position]) => position.top > 0 || position.left > 0,
  );

  if (entries.length === 0) {
    return () => {};
  }

  const startedAt = Date.now();
  let intervalId: number | undefined;

  const stop = () => {
    window.clearInterval(intervalId);

    for (const eventName of USER_INTERACTION_EVENTS) {
      window.removeEventListener(eventName, stop, { capture: true });
    }
  };

  const applyScrollPositions = () => {
    for (const [elementId, position] of entries) {
      const element = document.getElementById(elementId);

      if (element === null) {
        continue;
      }

      if (element.scrollTop !== position.top) {
        element.scrollTop = position.top;
      }

      if (element.scrollLeft !== position.left) {
        element.scrollLeft = position.left;
      }
    }

    if (Date.now() - startedAt > PRECATUR_SCROLL_RESTORE_DURATION_MS) {
      stop();
    }
  };

  for (const eventName of USER_INTERACTION_EVENTS) {
    window.addEventListener(eventName, stop, { capture: true, passive: true });
  }

  intervalId = window.setInterval(applyScrollPositions, 100);
  applyScrollPositions();

  return stop;
};
