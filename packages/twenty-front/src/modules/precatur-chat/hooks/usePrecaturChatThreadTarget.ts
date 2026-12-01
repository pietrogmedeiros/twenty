import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { useFindManyRecords } from '@/object-record/hooks/useFindManyRecords';
import { useFindOneRecord } from '@/object-record/hooks/useFindOneRecord';
import { PRECATUR_CHAT_DEAL_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturChatDealObjectName';
import { PRECATUR_CHAT_PRECATORIO_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturChatPrecatorioObjectName';
import { PRECATUR_CHAT_CASE_OBJECTS } from '@/precatur-chat/constants/PrecaturChatThreadAnchors';
import { type PrecaturChatTarget } from '@/precatur-chat/types/PrecaturChatTarget';
import {
  getPrecaturChatPrecatorioIdToResolve,
  getPrecaturChatThreadTarget,
  type PrecaturChatDeal,
} from '@/precatur-chat/utils/getPrecaturChatThreadTarget';
import { useMemo } from 'react';
import { isDefined } from 'twenty-shared/utils';

// Busca o negócio do caso: pela relação do registro ou, sem ela, pelo único
// negócio do precatório. Só pede relações que existem no workspace (o campo
// Pagamento → Negociação pode ainda não ter sido criado).
export const usePrecaturChatThreadTarget = (target: PrecaturChatTarget) => {
  const caseObject =
    PRECATUR_CHAT_CASE_OBJECTS[target.targetObjectNameSingular];
  const isPrecatorio =
    target.targetObjectNameSingular === PRECATUR_CHAT_PRECATORIO_OBJECT_NAME;

  const { objectMetadataItem } = useObjectMetadataItem({
    objectNameSingular: target.targetObjectNameSingular,
  });

  const recordGqlFields = useMemo(() => {
    const hasField = (fieldName: string | undefined) =>
      isDefined(fieldName) &&
      objectMetadataItem.fields.some(
        (field) => field.name === fieldName && field.isActive !== false,
      );

    return {
      id: true,
      ...(hasField(caseObject?.dealRelationFieldName)
        ? {
            [caseObject?.dealRelationFieldName as string]: {
              id: true,
              name: true,
            },
          }
        : {}),
      ...(hasField(caseObject?.precatorioRelationFieldName)
        ? { [caseObject?.precatorioRelationFieldName as string]: { id: true } }
        : {}),
    };
  }, [caseObject, objectMetadataItem.fields]);

  const shouldFetchRecord = isDefined(caseObject) && !isPrecatorio;

  const { record, loading: recordLoading } = useFindOneRecord({
    objectNameSingular: target.targetObjectNameSingular,
    objectRecordId: target.targetRecordId,
    recordGqlFields,
    skip: !shouldFetchRecord,
  });

  const pageRecord = !shouldFetchRecord
    ? null
    : recordLoading
      ? undefined
      : ((record as Record<string, unknown> | undefined) ?? null);

  const precatorioId = getPrecaturChatPrecatorioIdToResolve({
    target,
    record: pageRecord,
  });

  const { records: dealRecords, loading: dealsLoading } = useFindManyRecords({
    objectNameSingular: PRECATUR_CHAT_DEAL_OBJECT_NAME,
    filter: { precatorioId: { eq: precatorioId ?? '' } },
    limit: 2,
    recordGqlFields: { id: true, name: true },
    skip: !isDefined(precatorioId),
  });

  const precatorioDeals: PrecaturChatDeal[] | undefined =
    !isDefined(precatorioId) || dealsLoading
      ? undefined
      : dealRecords.map((deal) => ({
          id: deal.id,
          name: typeof deal.name === 'string' ? deal.name : null,
        }));

  return getPrecaturChatThreadTarget({
    target,
    record: pageRecord,
    precatorioDeals,
  });
};
