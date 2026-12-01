import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { PRECATUR_DOCUMENT_FOLDER } from '@/precatur-documents/constants/PrecaturDocumentFolder';

// Objeto de um caso da Precatur: o próprio Precatório (a pasta) ou um objeto
// ligado a ele pelo campo "precatorio" (Negociação, Análise, Pós-compra...).
// Mesmo critério das regras de documento (getPrecaturDocumentRuleCandidates).
// Os demais objetos (empresa, pessoa...) ficam com a aba Arquivos padrão.
export const isPrecaturDocumentCaseObject = (
  objectMetadataItem: Pick<EnrichedObjectMetadataItem, 'nameSingular'> & {
    fields: { name: string; isActive?: boolean | null }[];
  },
) =>
  objectMetadataItem.nameSingular ===
    PRECATUR_DOCUMENT_FOLDER.folderObjectName ||
  objectMetadataItem.fields.some(
    (field) =>
      field.name === PRECATUR_DOCUMENT_FOLDER.folderRelationFieldName &&
      field.isActive !== false,
  );
