import { v4 as uuidv4 } from 'uuid';

const VISIBLE_TAB_HEARTBEAT_KEY_PREFIX = 'precaturNotificationVisibleTabAt:';
// A aba visível renova a cada 15 s; acima disso, não há aba visível
const VISIBLE_TAB_HEARTBEAT_FRESH_IN_MS = 35 * 1000;

// Identifica esta aba: a aba que acabou de ir para trás não pode tomar o
// próprio sinal como se fosse de outra
const CURRENT_TAB_ID = uuidv4();

// "Sinal de vida" da aba que a pessoa está olhando: só com ele uma aba
// escondida deixa as recém-chegadas para a outra. Sozinha, avisa na hora.
export const writePrecaturNotificationVisibleTabHeartbeat = (
  workspaceMemberId: string,
  nowInMs: number,
) => {
  try {
    window.localStorage.setItem(
      `${VISIBLE_TAB_HEARTBEAT_KEY_PREFIX}${workspaceMemberId}`,
      JSON.stringify({ tabId: CURRENT_TAB_ID, at: nowInMs }),
    );
  } catch {
    // Sem gravação, cada aba avisa sozinha (no máximo um aviso a mais)
  }
};

export const hasOtherVisiblePrecaturNotificationTab = (
  workspaceMemberId: string,
  nowInMs: number,
): boolean => {
  try {
    const rawHeartbeat = window.localStorage.getItem(
      `${VISIBLE_TAB_HEARTBEAT_KEY_PREFIX}${workspaceMemberId}`,
    );
    const heartbeat: unknown =
      rawHeartbeat === null ? null : JSON.parse(rawHeartbeat);

    if (typeof heartbeat !== 'object' || heartbeat === null) {
      return false;
    }

    const { tabId, at } = heartbeat as { tabId?: unknown; at?: unknown };

    return (
      typeof tabId === 'string' &&
      tabId !== CURRENT_TAB_ID &&
      typeof at === 'number' &&
      nowInMs - at <= VISIBLE_TAB_HEARTBEAT_FRESH_IN_MS
    );
  } catch {
    return false;
  }
};
