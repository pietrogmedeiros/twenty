// Espelha o servidor (precatur-stage-move-check.type.ts): o que falta para o
// registro entrar na etapa. "name" é o nome do campo (no próprio registro ou
// na negociação ligada) ou o tipo do documento.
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
  missingItems: PrecaturStageMoveMissingItem[];
  advisoryItems: PrecaturStageMoveMissingItem[];
  dealId: string | null;
};
