import { PRECATUR_CHAT_PRECATORIO_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturChatPrecatorioObjectName';

// Precatur: a conversa é uma só por caso e fica na Negociação.
//  - Registros ligados direto a uma negociação (campo "negociacao") usam a
//    conversa dela.
//  - Registros que só se ligam ao precatório (e o próprio Precatório) usam a
//    conversa do negócio quando o precatório tem um negócio só; com vários
//    credores não há como escolher, e o registro fica com a própria conversa.
//  - A Análise Jurídica sem negócio ligado fica com a própria conversa (é lá
//    que o servidor posta a cobrança de documentos nesse caso), por isso ela
//    não usa o atalho pelo precatório.
// A mesma regra está no script que junta as conversas antigas
// (twenty_local_unificar_chat.py).
export type PrecaturChatCaseObject = {
  dealRelationFieldName?: string;
  precatorioRelationFieldName?: string;
};

export const PRECATUR_CHAT_CASE_OBJECTS: Record<
  string,
  PrecaturChatCaseObject
> = {
  analiseJuridica: { dealRelationFieldName: 'negociacao' },
  acompanhamentoPosCompra: {
    dealRelationFieldName: 'negociacao',
    precatorioRelationFieldName: 'precatorio',
  },
  direitoCreditorio: {
    dealRelationFieldName: 'negociacao',
    precatorioRelationFieldName: 'precatorio',
  },
  pagamento: {
    dealRelationFieldName: 'negociacao',
    precatorioRelationFieldName: 'precatorio',
  },
  processoAdministrativo: { precatorioRelationFieldName: 'precatorio' },
  [PRECATUR_CHAT_PRECATORIO_OBJECT_NAME]: {},
};
