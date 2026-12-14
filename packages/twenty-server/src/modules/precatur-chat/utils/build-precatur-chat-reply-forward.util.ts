import { isDefined } from 'twenty-shared/utils';

import { PRECATUR_CHAT_REPLY_SNIPPET_MAX_LENGTH } from 'src/modules/precatur-chat/constants/precatur-chat-reply-forward.constant';

export type PrecaturChatOriginalMessage = {
  id: string;
  body?: string | null;
  targetObjectNameSingular?: string | null;
  targetRecordId?: string | null;
  targetRecordLabel?: string | null;
  attachmentIds?: string[] | null;
  createdAt?: string | Date | null;
  createdBy?: {
    workspaceMemberId?: string | null;
    name?: string | null;
  } | null;
  encaminhadaDe?: PrecaturChatForwardOrigin | null;
};

// Trecho citado em cima da resposta
export type PrecaturChatReplySnapshot = {
  mensagemId: string;
  autorId: string | null;
  autorNome: string;
  texto: string;
  temAnexo: boolean;
  criadaEm: string | null;
};

// "Encaminhada de ..." em cima da mensagem encaminhada
export type PrecaturChatForwardOrigin = {
  mensagemId: string;
  autorId: string | null;
  autorNome: string;
  criadaEm: string | null;
  objeto: string | null;
  registroId: string | null;
  registroLabel: string | null;
};

const toIsoString = (value: string | Date | null | undefined) =>
  isDefined(value) ? new Date(value).toISOString() : null;

export const isSamePrecaturChatThread = (
  message: Pick<
    PrecaturChatOriginalMessage,
    'targetObjectNameSingular' | 'targetRecordId'
  >,
  record: Record<string, unknown>,
) =>
  isDefined(message.targetObjectNameSingular) &&
  isDefined(message.targetRecordId) &&
  message.targetObjectNameSingular === record.targetObjectNameSingular &&
  message.targetRecordId === record.targetRecordId;

export const buildPrecaturChatReplySnapshot = (
  original: PrecaturChatOriginalMessage,
): PrecaturChatReplySnapshot => {
  const body = (original.body ?? '').trim();

  return {
    mensagemId: original.id,
    autorId: original.createdBy?.workspaceMemberId ?? null,
    autorNome: original.createdBy?.name?.trim() || 'Sistema',
    texto:
      body.length > PRECATUR_CHAT_REPLY_SNIPPET_MAX_LENGTH
        ? `${body.slice(0, PRECATUR_CHAT_REPLY_SNIPPET_MAX_LENGTH).trimEnd()}…`
        : body,
    temAnexo: (original.attachmentIds ?? []).length > 0,
    criadaEm: toIsoString(original.createdAt),
  };
};

// Encaminhar uma mensagem que já era encaminhada mantém o autor original,
// como no Bitrix
export const buildPrecaturChatForwardOrigin = (
  original: PrecaturChatOriginalMessage,
): PrecaturChatForwardOrigin =>
  isDefined(original.encaminhadaDe)
    ? original.encaminhadaDe
    : {
        mensagemId: original.id,
        autorId: original.createdBy?.workspaceMemberId ?? null,
        autorNome: original.createdBy?.name?.trim() || 'Sistema',
        criadaEm: toIsoString(original.createdAt),
        objeto: original.targetObjectNameSingular ?? null,
        registroId: original.targetRecordId ?? null,
        registroLabel: original.targetRecordLabel ?? null,
      };
