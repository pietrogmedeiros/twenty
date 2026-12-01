import { type MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';

// Documentos que só existem depois que o negócio fecha: nenhuma etapa da
// análise os exige, então a aba Arquivos só avisa quando eles entram.
export const PRECATUR_DOCUMENT_LATER_NOTES: Readonly<
  Record<string, MessageDescriptor>
> = {
  CONTRATO_HONORARIOS: msg`after the deal is closed`,
  CONTRATO_CESSAO: msg`after the deal is closed`,
  COMPROVANTE_PAGAMENTO: msg`after the deal is closed`,
};
