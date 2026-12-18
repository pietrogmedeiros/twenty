import { createAtomState } from '@/ui/utilities/state/jotai/utils/createAtomState';

// Anexos enviados no pop-up aberto: se ele for cancelado, vão para a lixeira;
// enquanto houver envio em andamento, o pop-up não fecha
export type PrecaturStageMoveAttachments = {
  createdAttachmentIds: string[];
  uploadingCount: number;
};

export const precaturStageMoveAttachmentsState =
  createAtomState<PrecaturStageMoveAttachments>({
    key: 'precaturStageMoveAttachmentsState',
    defaultValue: { createdAttachmentIds: [], uploadingCount: 0 },
  });
