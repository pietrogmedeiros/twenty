import { PRECATUR_CHAT_MESSAGE_OBJECT_NAME } from 'src/modules/precatur-chat/constants/precatur-chat-object-names.constant';
import { PRECATUR_CHAT_REACTIONS_FIELD_NAME } from 'src/modules/precatur-chat/constants/precatur-chat-reactions.constant';

// Campos que o ORM muda sozinho em toda gravação
const AUTOMATIC_FIELD_NAMES = ['updatedAt', 'updatedBy'];

// Reagir a uma mensagem do chat grava só "reacoes" (e a hora da gravação).
// Isso não vira linha de histórico (timeline) nem registro de auditoria: o
// tempo real continua avisando as telas abertas.
export const isPrecaturChatReactionOnlyEvent = (
  objectNameSingular: string,
  event: { properties?: unknown },
): boolean => {
  if (objectNameSingular !== PRECATUR_CHAT_MESSAGE_OBJECT_NAME) {
    return false;
  }

  const diff = (event.properties as { diff?: unknown } | undefined)?.diff;

  if (typeof diff !== 'object' || diff === null) {
    return false;
  }

  const changedFieldNames = Object.keys(diff);

  return (
    changedFieldNames.includes(PRECATUR_CHAT_REACTIONS_FIELD_NAME) &&
    changedFieldNames.every(
      (fieldName) =>
        fieldName === PRECATUR_CHAT_REACTIONS_FIELD_NAME ||
        AUTOMATIC_FIELD_NAMES.includes(fieldName),
    )
  );
};
