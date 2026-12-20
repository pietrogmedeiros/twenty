import { PRECATUR_RETURN_WINDOW_MAX_MS } from '@/precatur-record-show-return/constants/PrecaturReturnWindowMaxMs';
import { PRECATUR_RETURN_WINDOW_STABLE_MS } from '@/precatur-record-show-return/constants/PrecaturReturnWindowStableMs';
import { PRECATUR_RETURN_WINDOW_TICK_MS } from '@/precatur-record-show-return/constants/PrecaturReturnWindowTickMs';
import { PRECATUR_USER_INTERACTION_EVENTS } from '@/precatur-record-show-return/constants/PrecaturUserInteractionEvents';
import { type PrecaturScrollPositions } from '@/precatur-record-show-return/types/PrecaturScrollPositions';

// Janela logo depois da volta à lista: reaplica a rolagem guardada até ela
// ficar no lugar (os cards chegam em páginas), até o tempo máximo ou até o
// usuário mexer na tela. Ao terminar chama onEnd (uma vez). Devolve a função
// que encerra a janela.
export const startPrecaturReturnWindow = ({
  scrollPositions,
  onEnd,
}: {
  scrollPositions: PrecaturScrollPositions;
  onEnd: () => void;
}) => {
  const entries = Object.entries(scrollPositions).filter(
    ([, position]) => position.top > 0 || position.left > 0,
  );
  const startedAt = Date.now();
  let stableSince: number | null = null;
  let hasEnded = false;
  let intervalId: number | undefined;

  const stop = () => {
    if (hasEnded) {
      return;
    }

    hasEnded = true;
    window.clearInterval(intervalId);

    for (const eventName of PRECATUR_USER_INTERACTION_EVENTS) {
      window.removeEventListener(eventName, stop, { capture: true });
    }

    onEnd();
  };

  const tick = () => {
    let isEveryPositionApplied = true;

    for (const [elementId, position] of entries) {
      const element = document.getElementById(elementId);

      if (element === null) {
        isEveryPositionApplied = false;
        continue;
      }

      if (element.scrollTop !== position.top) {
        element.scrollTop = position.top;
      }

      if (element.scrollLeft !== position.left) {
        element.scrollLeft = position.left;
      }

      if (
        element.scrollTop !== position.top ||
        element.scrollLeft !== position.left
      ) {
        isEveryPositionApplied = false;
      }
    }

    const now = Date.now();

    stableSince = isEveryPositionApplied ? (stableSince ?? now) : null;

    if (
      now - startedAt >= PRECATUR_RETURN_WINDOW_MAX_MS ||
      (stableSince !== null &&
        now - stableSince >= PRECATUR_RETURN_WINDOW_STABLE_MS)
    ) {
      stop();
    }
  };

  for (const eventName of PRECATUR_USER_INTERACTION_EVENTS) {
    window.addEventListener(eventName, stop, { capture: true, passive: true });
  }

  intervalId = window.setInterval(tick, PRECATUR_RETURN_WINDOW_TICK_MS);
  tick();

  return stop;
};
