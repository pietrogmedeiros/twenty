// Rolagem de cada área rolável da lista (quadro Kanban, tabela, calendário), pelo id do elemento.
export type PrecaturScrollPositions = Record<
  string,
  { top: number; left: number }
>;
