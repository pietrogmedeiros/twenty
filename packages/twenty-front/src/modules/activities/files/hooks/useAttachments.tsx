import { type Attachment } from '@/activities/files/types/Attachment';
import { type ActivityTargetableObject } from '@/activities/types/ActivityTargetableEntity';
import { getActivityTargetObjectFieldIdName } from '@/activities/utils/getActivityTargetObjectFieldIdName';
import { useEffect, useState } from 'react';
import { QUERY_MAX_RECORDS } from 'twenty-shared/constants';
import { CoreObjectNameSingular } from 'twenty-shared/types';
import { useFindManyRecords } from '@/object-record/hooks/useFindManyRecords';
// Precatur: aceita vários alvos para a aba Arquivos mostrar a pasta do
// precatório junto com os anexos do próprio card
export const useAttachments = (
  targetableObjects: ActivityTargetableObject | ActivityTargetableObject[],
) => {
  const targetFilters = (
    Array.isArray(targetableObjects) ? targetableObjects : [targetableObjects]
  ).map((targetableObject) => ({
    [getActivityTargetObjectFieldIdName({
      nameSingular: targetableObject.targetObjectNameSingular,
    })]: {
      eq: targetableObject.id,
    },
  }));

  const {
    records: attachments,
    loading,
    totalCount,
    hasNextPage,
    fetchMoreRecords,
  } = useFindManyRecords<Attachment>({
    objectNameSingular: CoreObjectNameSingular.Attachment,
    filter:
      targetFilters.length === 1 ? targetFilters[0] : { or: targetFilters },
    orderBy: [
      {
        createdAt: 'DescNullsFirst',
      },
    ],
    // Precatur: a pasta do precatório passa de 60 arquivos (limite padrão) e
    // a aba não tem "carregar mais": os mais antigos (ofício, sentença,
    // cálculo homologado da migração) sumiam da lista e do checklist
    limit: QUERY_MAX_RECORDS,
  });

  // Precatur: busca as páginas seguintes sozinho até trazer todos os anexos
  const [isFetchingMore, setIsFetchingMore] = useState(false);
  const [hasFetchMoreFailed, setHasFetchMoreFailed] = useState(false);

  useEffect(() => {
    if (
      loading ||
      hasNextPage !== true ||
      hasFetchMoreFailed ||
      isFetchingMore
    ) {
      return;
    }

    setIsFetchingMore(true);
    fetchMoreRecords()
      .then((result) => {
        if (result !== undefined && 'error' in result) {
          setHasFetchMoreFailed(true);
        }
      })
      .catch(() => setHasFetchMoreFailed(true))
      .finally(() => setIsFetchingMore(false));
  }, [
    loading,
    hasNextPage,
    hasFetchMoreFailed,
    isFetchingMore,
    fetchMoreRecords,
    attachments.length,
  ]);

  return {
    attachments,
    // Enquanto faltam páginas, o checklist não pode dizer que falta documento
    loading: loading || (hasNextPage === true && !hasFetchMoreFailed),
    totalCountAttachments: totalCount,
  };
};
