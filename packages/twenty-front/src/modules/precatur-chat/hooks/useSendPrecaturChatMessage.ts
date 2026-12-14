import { useCreateOneRecord } from '@/object-record/hooks/useCreateOneRecord';
import { PRECATUR_CHAT_MESSAGE_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturChatMessageObjectName';
import { usePrecaturChatMessageRecordGqlFields } from '@/precatur-chat/hooks/usePrecaturChatMessageRecordGqlFields';
import { type PrecaturChatMessage } from '@/precatur-chat/types/PrecaturChatMessage';
import { type PrecaturChatTarget } from '@/precatur-chat/types/PrecaturChatTarget';
import { isDefined } from 'twenty-shared/utils';

const MESSAGE_NAME_MAX_LENGTH = 80;

export type SendPrecaturChatMessageInput = {
  body: string;
  mentionedWorkspaceMemberIds: string[];
  attachmentIds: string[];
  // Resposta: o servidor busca a original e monta o trecho citado
  replyToMessageId?: string;
};

export const buildPrecaturChatMessageName = (
  body: string | null | undefined,
  hasAttachments: boolean,
) => {
  // `name` é o identificador do registro: vira a prévia em buscas e listas
  const preview =
    (body ?? '').trim() || (hasAttachments ? 'Anexo' : 'Mensagem');

  return preview.slice(0, MESSAGE_NAME_MAX_LENGTH);
};

export const useSendPrecaturChatMessage = ({
  targetObjectNameSingular,
  targetRecordId,
  targetRecordLabel,
}: PrecaturChatTarget & { targetRecordLabel: string }) => {
  const { recordGqlFields } = usePrecaturChatMessageRecordGqlFields();
  const { createOneRecord, loading } = useCreateOneRecord<PrecaturChatMessage>({
    objectNameSingular: PRECATUR_CHAT_MESSAGE_OBJECT_NAME,
    recordGqlFields,
  });

  const sendPrecaturChatMessage = async ({
    body,
    mentionedWorkspaceMemberIds,
    attachmentIds,
    replyToMessageId,
  }: SendPrecaturChatMessageInput) =>
    createOneRecord({
      name: buildPrecaturChatMessageName(body, attachmentIds.length > 0),
      body,
      targetObjectNameSingular,
      targetRecordId,
      targetRecordLabel,
      mentionedWorkspaceMemberIds,
      attachmentIds,
      ...(isDefined(replyToMessageId)
        ? { respondeMensagemId: replyToMessageId }
        : {}),
    });

  return { sendPrecaturChatMessage, isSending: loading };
};
