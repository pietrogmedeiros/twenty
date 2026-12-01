import { getPrecaturMissingDocuments } from 'src/modules/precatur-documents/utils/get-precatur-missing-documents.util';

export type PrecaturRuleItemsByStage = { label: string; items: string[] }[];

// Documentos que faltam, agrupados pela etapa que os exige. Documento exigido
// em mais de uma etapa aparece só na primeira; etapa sem falta some.
export const getPrecaturMissingDocumentsByStage = ({
  ruleItemsByStage,
  record,
  presentDocumentTypes,
  documentTypeLabelByValue,
}: {
  ruleItemsByStage: PrecaturRuleItemsByStage;
  record: Record<string, unknown>;
  presentDocumentTypes: Set<string>;
  documentTypeLabelByValue: Map<string, string>;
}): { label: string; missing: string[] }[] => {
  const alreadyListed = new Set<string>();

  return ruleItemsByStage
    .map(({ label, items }) => ({
      label,
      missing: getPrecaturMissingDocuments({
        ruleItems: items,
        record,
        presentDocumentTypes,
        documentTypeLabelByValue,
      }).filter((document) => {
        if (alreadyListed.has(document)) {
          return false;
        }

        alreadyListed.add(document);

        return true;
      }),
    }))
    .filter((group) => group.missing.length > 0);
};
