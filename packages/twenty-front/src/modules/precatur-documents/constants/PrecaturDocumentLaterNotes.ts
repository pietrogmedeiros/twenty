import { type MessageDescriptor } from '@lingui/core';
import { msg } from '@lingui/core/macro';

// Documentos que só existem depois que o negócio fecha: nenhuma etapa da
// análise os exige, então a aba Arquivos só avisa quando eles entram.
// (O contrato de honorários do advogado é peça da pré-análise: não entra aqui.)
export const PRECATUR_DOCUMENT_LATER_NOTES: Readonly<
  Record<string, MessageDescriptor>
> = {
  CONTRATO_CESSAO: msg`after the deal is closed`,
  COMPROVANTE_PAGAMENTO: msg`after the deal is closed`,
};
