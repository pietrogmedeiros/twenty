import { type PrecaturStageMoveMissingItem } from 'src/modules/precatur-stage-rules/types/precatur-stage-move-check.type';

// Como o item aparece na mensagem de erro da mudança de etapa
export const getPrecaturStageMoveMissingItemMessageLabel = (
  item: PrecaturStageMoveMissingItem,
): string => {
  switch (item.kind) {
    case 'dealField':
      return `${item.label} (no negócio)`;
    case 'document':
      return `documento ${item.label}`;
    default:
      return item.label;
  }
};
