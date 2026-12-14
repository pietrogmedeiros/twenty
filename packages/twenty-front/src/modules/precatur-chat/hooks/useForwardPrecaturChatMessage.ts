import { useCreateOneRecord } from '@/object-record/hooks/useCreateOneRecord';
import { PRECATUR_CHAT_MESSAGE_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturChatMessageObjectName';
import { usePrecaturChatMessageRecordGqlFields } from '@/precatur-chat/hooks/usePrecaturChatMessageRecordGqlFields';
import { buildPrecaturChatMessageName } from '@/precatur-chat/hooks/useSendPrecaturChatMessage';
import { type PrecaturChatMessage } from '@/precatur-chat/types/PrecaturChatMessage';
import { type PrecaturChatTarget } from '@/precatur-chat/types/PrecaturChatTarget';

// Encaminhar: cria na outra conversa uma mensagem que aponta para a original.
// O texto e os anexos mandados aqui só valem até a resposta: o servidor
// copia os da original e grava "Encaminhada de ...".
export const useForwardPrecaturChatMessage = () => {
  const { recordGqlFields } = usePrecaturChatMessageRecordGqlFields();
  const { createOneRecord } = useCreateOneRecord<PrecaturChatMessage>({
    objectNameSingular: PRECATUR_CHAT_MESSAGE_OBJECT_NAME,
    recordGqlFields,
  });

  const forwardPrecaturChatMessage = async ({
    message,
    destination,
  }: {
    message: PrecaturChatMessage;
    destination: PrecaturChatTarget & { targetRecordLabel: string };
  }) =>
    createOneRecord({
      name: buildPrecaturChatMessageName(
        message.body,
        (message.attachmentIds ?? []).length > 0,
      ),
      body: message.body ?? '',
      targetObjectNameSingular: destination.targetObjectNameSingular,
      targetRecordId: destination.targetRecordId,
      targetRecordLabel: destination.targetRecordLabel,
      mentionedWorkspaceMemberIds: [],
      attachmentIds: message.attachmentIds ?? [],
      encaminhadaDeMensagemId: message.id,
    });

  return { forwardPrecaturChatMessage };
};
