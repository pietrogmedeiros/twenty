import { type FieldMetadataItemOption } from '@/object-metadata/types/FieldMetadataItem';
import { PRECATUR_DOCUMENT_FOLDER } from '@/precatur-documents/constants/PrecaturDocumentFolder';
import {
  PRECATUR_DOCUMENT_SECTIONS,
  type PrecaturDocumentSection,
} from '@/precatur-documents/constants/PrecaturDocumentSections';

export type PrecaturDocumentChecklistItem<T> = {
  value: string;
  label: string;
  attachments: T[];
};

export type PrecaturDocumentChecklistSection<T> = Pick<
  PrecaturDocumentSection,
  'key' | 'title' | 'area'
> & {
  items: PrecaturDocumentChecklistItem<T>[];
  // Quantos documentos esperados do bloco já têm ao menos um arquivo
  filledCount: number;
};

const OTHER_DOCUMENT_TYPE = 'OUTRO';

export const getPrecaturAttachmentDocumentType = (attachment: object) => {
  const value = (attachment as Record<string, unknown>)[
    PRECATUR_DOCUMENT_FOLDER.documentTypeFieldName
  ];

  return typeof value === 'string' && value !== '' ? value : null;
};

// Distribui os anexos nos blocos por área. "requiredOthers" são os tipos que
// uma regra exige mas que não têm bloco na tela (tipo "Outro", tipo novo ou
// opção desativada): viram linhas próprias, para aparecerem e receberem upload.
// "others" são os arquivos sem tipo, do tipo "Outro" ou de um tipo que não está
// em nenhum bloco nem em "requiredOthers": nada some.
export const groupPrecaturDocumentsBySection = <T extends object>(
  attachments: T[],
  documentTypeOptions: FieldMetadataItemOption[],
  requiredDocumentTypes: string[] = [],
) => {
  const labelByType = new Map(
    documentTypeOptions.map((option) => [option.value, option.label]),
  );

  const sections = PRECATUR_DOCUMENT_SECTIONS.map<
    PrecaturDocumentChecklistSection<T>
  >((section) => {
    const items = section.documentTypes
      .filter((documentType) => labelByType.has(documentType))
      .map((documentType) => ({
        value: documentType,
        label: labelByType.get(documentType) ?? documentType,
        attachments: attachments.filter(
          (attachment) =>
            getPrecaturAttachmentDocumentType(attachment) === documentType,
        ),
      }));

    return {
      key: section.key,
      title: section.title,
      area: section.area,
      items,
      filledCount: items.filter((item) => item.attachments.length > 0).length,
    };
  }).filter((section) => section.items.length > 0);

  const typesShownInSections = new Set(
    sections.flatMap((section) => section.items.map((item) => item.value)),
  );

  const requiredOthers = [...new Set(requiredDocumentTypes)]
    .filter((documentType) => !typesShownInSections.has(documentType))
    .map<PrecaturDocumentChecklistItem<T>>((documentType) => ({
      value: documentType,
      label: labelByType.get(documentType) ?? documentType,
      attachments: attachments.filter(
        (attachment) =>
          getPrecaturAttachmentDocumentType(attachment) === documentType,
      ),
    }));

  const requiredOtherTypes = new Set(requiredOthers.map((item) => item.value));

  const others = attachments.filter((attachment) => {
    const documentType = getPrecaturAttachmentDocumentType(attachment);

    if (documentType !== null && requiredOtherTypes.has(documentType)) {
      return false;
    }

    // Tipo de bloco com a opção desativada também cai aqui (não tem linha)
    return (
      documentType === null ||
      documentType === OTHER_DOCUMENT_TYPE ||
      !typesShownInSections.has(documentType)
    );
  });

  return { sections, requiredOthers, others };
};
