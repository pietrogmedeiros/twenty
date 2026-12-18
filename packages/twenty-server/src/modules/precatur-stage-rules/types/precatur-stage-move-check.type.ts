// Precatur: o que falta para um registro entrar numa etapa, item a item (o
// pop-up da tela pede cada um). "name" é o nome do campo (no próprio registro
// ou na negociação ligada) ou o tipo do documento.
export type PrecaturStageMoveMissingItemKind =
  | 'field'
  | 'dealField'
  | 'document';

export type PrecaturStageMoveMissingItem = {
  kind: PrecaturStageMoveMissingItemKind;
  name: string;
  label: string;
};

export type PrecaturStageMoveCheck = {
  stageFieldName: string;
  stageValue: string;
  stageLabel: string;
  // Travam a mudança
  missingItems: PrecaturStageMoveMissingItem[];
  // Itens "aviso:<campo>" vazios: recomendados, não travam
  advisoryItems: PrecaturStageMoveMissingItem[];
  // Negociação ligada ao registro (onde ficam os itens "dealField")
  dealId: string | null;
};
