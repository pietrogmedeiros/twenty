import { useUpdateOneRecord } from '@/object-record/hooks/useUpdateOneRecord';
import { PRECATUR_CHAT_MESSAGE_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturChatMessageObjectName';
import { usePrecaturChatMessageRecordGqlFields } from '@/precatur-chat/hooks/usePrecaturChatMessageRecordGqlFields';
import { type PrecaturChatMessage } from '@/precatur-chat/types/PrecaturChatMessage';
import { useState } from 'react';

const MESSAGE_NAME_MAX_LENGTH = 80;

export type EditPrecaturChatMessageInput = {
  messageId: string;
  body: string;
  hasAttachments: boolean;
  mentionedWorkspaceMemberIds: string[];
};

// Troca só o texto: as menções são recalculadas pelo texto novo (quem entrou
// passa a ser marcado, quem saiu deixa de ser) e a edição não manda e-mail
export const useEditPrecaturChatMessage = () => {
  const { recordGqlFields } = usePrecaturChatMessageRecordGqlFields();
  const { updateOneRecord } = useUpdateOneRecord();
  const [isSavingEdit, setIsSavingEdit] = useState(false);

  const editPrecaturChatMessage = async ({
    messageId,
    body,
    hasAttachments,
    mentionedWorkspaceMemberIds,
  }: EditPrecaturChatMessageInput) => {
    const trimmedBody = body.trim();
    const preview = trimmedBody || (hasAttachments ? 'Anexo' : '');

    setIsSavingEdit(true);

    try {
      // O servidor carimba a hora real da edição; esta só aparece até a
      // resposta chegar
      await updateOneRecord<PrecaturChatMessage>({
        objectNameSingular: PRECATUR_CHAT_MESSAGE_OBJECT_NAME,
        idToUpdate: messageId,
        updateOneRecordInput: {
          name: preview.slice(0, MESSAGE_NAME_MAX_LENGTH),
          body: trimmedBody,
          mentionedWorkspaceMemberIds,
          editedAt: new Date().toISOString(),
        },
        recordGqlFields,
      });

      return true;
    } catch {
      return false;
    } finally {
      setIsSavingEdit(false);
    }
  };

  return { editPrecaturChatMessage, isSavingEdit };
};
