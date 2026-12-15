import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { PRECATUR_CHAT_MESSAGE_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturChatMessageObjectName';
import { PRECATUR_CHAT_MESSAGE_OPTIONAL_GQL_FIELD_NAMES } from '@/precatur-chat/constants/PrecaturChatMessageOptionalGqlFieldNames';
import { PRECATUR_CHAT_MESSAGE_RECORD_GQL_FIELDS } from '@/precatur-chat/constants/PrecaturChatMessageRecordGqlFields';
import { useMemo } from 'react';

// Campos da consulta de mensagens neste workspace, e o que dá para fazer com
// eles (responder e encaminhar só aparecem quando os campos existem)
export const usePrecaturChatMessageRecordGqlFields = () => {
  const { objectMetadataItem } = useObjectMetadataItem({
    objectNameSingular: PRECATUR_CHAT_MESSAGE_OBJECT_NAME,
  });

  return useMemo(() => {
    const fieldNames = new Set(
      objectMetadataItem.fields
        .filter((field) => field.isActive !== false)
        .map((field) => field.name),
    );
    const optionalFieldNames =
      PRECATUR_CHAT_MESSAGE_OPTIONAL_GQL_FIELD_NAMES.filter((fieldName) =>
        fieldNames.has(fieldName),
      );

    return {
      recordGqlFields: {
        ...PRECATUR_CHAT_MESSAGE_RECORD_GQL_FIELDS,
        ...Object.fromEntries(
          optionalFieldNames.map((fieldName) => [fieldName, true]),
        ),
      },
      canReply:
        fieldNames.has('respondeMensagemId') &&
        fieldNames.has('respondeTrecho'),
      canForward:
        fieldNames.has('encaminhadaDeMensagemId') &&
        fieldNames.has('encaminhadaDe'),
      canReact: fieldNames.has('reacoes'),
    };
  }, [objectMetadataItem.fields]);
};
