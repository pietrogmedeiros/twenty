import { type PrecaturChatMessage } from '@/precatur-chat/types/PrecaturChatMessage';
import { getPrecaturChatThreadKey } from '@/precatur-chat/utils/getPrecaturChatThreadKey';
import { AppPath } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

export const PRECATUR_CHAT_THREAD_SEARCH_PARAM = 'conversa';
export const PRECATUR_CHAT_MESSAGE_SEARCH_PARAM = 'mensagem';

// Link para uma mensagem: abre a caixa "Bate-papos" na conversa certa e
// rola até a mensagem (o mesmo formato do link que o sino usa)
export const buildPrecaturChatMessagePath = (
  message: Pick<
    PrecaturChatMessage,
    'id' | 'targetObjectNameSingular' | 'targetRecordId'
  >,
) => {
  if (
    !isDefined(message.targetObjectNameSingular) ||
    !isDefined(message.targetRecordId)
  ) {
    return null;
  }

  const searchParams = new URLSearchParams({
    [PRECATUR_CHAT_THREAD_SEARCH_PARAM]: getPrecaturChatThreadKey({
      targetObjectNameSingular: message.targetObjectNameSingular,
      targetRecordId: message.targetRecordId,
    }),
    [PRECATUR_CHAT_MESSAGE_SEARCH_PARAM]: message.id,
  });

  return `${AppPath.PrecaturChats}?${searchParams.toString()}`;
};

export const buildPrecaturChatMessageUrl = (
  message: Pick<
    PrecaturChatMessage,
    'id' | 'targetObjectNameSingular' | 'targetRecordId'
  >,
) => {
  const path = buildPrecaturChatMessagePath(message);

  return isDefined(path) ? `${window.location.origin}${path}` : null;
};

// Conversa a partir da chave do link ("objeto:id"), mesmo que ela não esteja
// entre as conversas recentes da caixa
export const parsePrecaturChatThreadKey = (key: string | null) => {
  if (!isDefined(key)) {
    return null;
  }

  const separatorIndex = key.indexOf(':');

  if (separatorIndex <= 0 || separatorIndex === key.length - 1) {
    return null;
  }

  return {
    targetObjectNameSingular: key.slice(0, separatorIndex),
    targetRecordId: key.slice(separatorIndex + 1),
  };
};
