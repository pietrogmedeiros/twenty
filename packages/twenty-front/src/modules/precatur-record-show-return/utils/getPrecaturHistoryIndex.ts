// Posição da entrada atual no histórico (o react-router grava `idx` em history.state).
export const getPrecaturHistoryIndex = (): number | null => {
  const historyIndex: unknown = window.history.state?.idx;

  return typeof historyIndex === 'number' ? historyIndex : null;
};
