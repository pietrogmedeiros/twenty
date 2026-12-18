const VISIBLE_TAB_HEARTBEAT_KEY_PREFIX = 'precaturNotificationVisibleTabAt:';
// A aba visível renova a cada 15 s; acima disso, não há aba visível
const VISIBLE_TAB_HEARTBEAT_FRESH_IN_MS = 35 * 1000;

// "Sinal de vida" da aba que a pessoa está olhando: só com ele uma aba
// escondida deixa as recém-chegadas para a outra. Sozinha, avisa na hora.
export const writePrecaturNotificationVisibleTabHeartbeat = (
  workspaceMemberId: string,
  nowInMs: number,
) => {
  try {
    window.localStorage.setItem(
      `${VISIBLE_TAB_HEARTBEAT_KEY_PREFIX}${workspaceMemberId}`,
      String(nowInMs),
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
    const heartbeatInMs = Number(
      window.localStorage.getItem(
        `${VISIBLE_TAB_HEARTBEAT_KEY_PREFIX}${workspaceMemberId}`,
      ),
    );

    return (
      Number.isFinite(heartbeatInMs) &&
      heartbeatInMs > 0 &&
      nowInMs - heartbeatInMs <= VISIBLE_TAB_HEARTBEAT_FRESH_IN_MS
    );
  } catch {
    return false;
  }
};
