import { useListenToObjectRecordOperationBrowserEvent } from '@/browser-event/hooks/useListenToObjectRecordOperationBrowserEvent';
import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { useFindManyRecords } from '@/object-record/hooks/useFindManyRecords';
import { PRECATUR_MIGRACAO_LOTE_LIMIT } from '@/precatur-migracao/constants/PrecaturMigracaoLoteLimit';
import { PRECATUR_MIGRACAO_LOTE_OBJECT_NAME } from '@/precatur-migracao/constants/PrecaturMigracaoLoteObjectName';
import { PRECATUR_MIGRACAO_LOTE_RECORD_GQL_FIELDS } from '@/precatur-migracao/constants/PrecaturMigracaoLoteRecordGqlFields';
import { PRECATUR_MIGRACAO_REFRESH_INTERVAL_MS } from '@/precatur-migracao/constants/PrecaturMigracaoRefreshIntervalMs';
import { type PrecaturMigracaoLote } from '@/precatur-migracao/types/PrecaturMigracaoLote';
import { useListenToEventsForQuery } from '@/sse-db-event/hooks/useListenToEventsForQuery';
import { useEffect } from 'react';

const LOTES_OPERATION_SIGNATURE = {
  objectNameSingular: PRECATUR_MIGRACAO_LOTE_OBJECT_NAME,
  variables: {},
};

// Chamar só quando useIsPrecaturMigracaoEnabled() for verdadeiro: buscar um
// objeto que não existe quebra a página
export const usePrecaturMigracaoLotes = () => {
  const { objectMetadataItem } = useObjectMetadataItem({
    objectNameSingular: PRECATUR_MIGRACAO_LOTE_OBJECT_NAME,
  });

  const { records, loading, refetch } =
    useFindManyRecords<PrecaturMigracaoLote>({
      objectNameSingular: PRECATUR_MIGRACAO_LOTE_OBJECT_NAME,
      orderBy: [{ numero: 'AscNullsLast' }],
      limit: PRECATUR_MIGRACAO_LOTE_LIMIT,
      recordGqlFields: PRECATUR_MIGRACAO_LOTE_RECORD_GQL_FIELDS,
      fetchPolicy: 'cache-and-network',
    });

  useListenToEventsForQuery({
    queryId: 'precatur-migracao-lotes',
    operationSignature: LOTES_OPERATION_SIGNATURE,
  });

  useListenToObjectRecordOperationBrowserEvent({
    objectMetadataItemId: objectMetadataItem.id,
    onObjectRecordOperationBrowserEvent: () => {
      void refetch();
    },
  });

  // Rede de segurança se a conexão de eventos em tempo real cair
  useEffect(() => {
    const interval = setInterval(() => {
      void refetch();
    }, PRECATUR_MIGRACAO_REFRESH_INTERVAL_MS);

    return () => clearInterval(interval);
  }, [refetch]);

  return { lotes: records, loading };
};
