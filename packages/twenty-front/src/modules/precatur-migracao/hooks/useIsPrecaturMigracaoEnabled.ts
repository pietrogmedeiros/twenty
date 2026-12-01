import { useObjectMetadataItems } from '@/object-metadata/hooks/useObjectMetadataItems';
import { PRECATUR_MIGRACAO_LOTE_OBJECT_NAME } from '@/precatur-migracao/constants/PrecaturMigracaoLoteObjectName';

// O objeto de lotes só existe onde o script de migração preparou o workspace
export const useIsPrecaturMigracaoEnabled = () => {
  const { objectMetadataItems } = useObjectMetadataItems();

  return objectMetadataItems.some(
    (objectMetadataItem) =>
      objectMetadataItem.nameSingular === PRECATUR_MIGRACAO_LOTE_OBJECT_NAME &&
      objectMetadataItem.isActive,
  );
};
