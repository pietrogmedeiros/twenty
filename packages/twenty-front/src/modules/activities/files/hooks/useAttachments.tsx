import { type Attachment } from '@/activities/files/types/Attachment';
import { type ActivityTargetableObject } from '@/activities/types/ActivityTargetableEntity';
import { getActivityTargetObjectFieldIdName } from '@/activities/utils/getActivityTargetObjectFieldIdName';
import { CoreObjectNameSingular } from 'twenty-shared/types';
import { useFindManyRecords } from '@/object-record/hooks/useFindManyRecords';

// Precatur: a pasta do precatório passa de 60 arquivos (limite padrão) e a aba
// não tem "carregar mais": os mais antigos (ofício, sentença, cálculo
// homologado da migração) sumiam da lista e do checklist. Uma consulta só, com
// folga (maior card em 21/12/2026: 98), em vez de paginação automática, que
// corre risco quando os alvos mudam no meio da carga. O servidor não limita
// `first` (common-find-many-query-runner.service.ts).
export const PRECATUR_ATTACHMENTS_QUERY_LIMIT = 1000;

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
  } = useFindManyRecords<Attachment>({
    objectNameSingular: CoreObjectNameSingular.Attachment,
    filter:
      targetFilters.length === 1 ? targetFilters[0] : { or: targetFilters },
    orderBy: [
      {
        createdAt: 'DescNullsFirst',
      },
    ],
    limit: PRECATUR_ATTACHMENTS_QUERY_LIMIT,
  });

  return {
    attachments,
    loading,
    totalCountAttachments: totalCount,
  };
};
