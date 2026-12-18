// Só as áreas roláveis das listas (ScrollWrapper do quadro, da tabela e do calendário);
// o painel lateral e os menus ficam de fora.
export const isPrecaturRestorableScrollWrapperId = (id: string) =>
  id.startsWith('scroll-wrapper-') && /record-(board|table|calendar)/.test(id);
