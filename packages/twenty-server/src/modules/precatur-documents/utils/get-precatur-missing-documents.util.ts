import {
  PRECATUR_ASSIGNOR_PAYMENT_ONLY_RULE_SUFFIX,
  PRECATUR_ASSIGNOR_PAYMENT_TYPE,
  PRECATUR_CERTIFICATE_FIELD_PREFIX,
  PRECATUR_CIVIL_CERTIFICATE_DOCUMENT_TYPE,
  PRECATUR_CIVIL_CERTIFICATE_IF_MARRIED_RULE_KEY,
  PRECATUR_CIVIL_STATUS_FIELD_NAME,
  PRECATUR_DOCUMENT_RULE_PREFIX,
  PRECATUR_FISCAL_MIRROR_DOCUMENT_TYPE,
  PRECATUR_FISCAL_MIRROR_IF_POSITIVE_RULE_KEY,
  PRECATUR_HAS_PRECATORIO_NUMBER_KEY,
  PRECATUR_MARRIED_CIVIL_STATUSES,
  PRECATUR_PAYMENT_TYPE_FIELD_NAME,
  PRECATUR_POSITIVE_CERTIFICATE_VALUE,
  PRECATUR_PRECATORIO_PROCESS_DOCUMENT_TYPE,
  PRECATUR_PRECATORIO_PROCESS_IF_NUMBER_RULE_KEY,
} from 'src/modules/precatur-documents/constants/precatur-documents.constants';

export const isPrecaturDocumentRuleItem = (ruleItem: string) =>
  ruleItem.startsWith(PRECATUR_DOCUMENT_RULE_PREFIX);

// Estado civil vem da Negociação; na Análise o validador o copia para o registro.
// Sem estado civil informado, a certidão não é cobrada.
const isMarried = (record: Record<string, unknown>) => {
  const civilStatus = record[PRECATUR_CIVIL_STATUS_FIELD_NAME];

  return (
    typeof civilStatus === 'string' &&
    PRECATUR_MARRIED_CIVIL_STATUSES.includes(civilStatus)
  );
};

const hasPositiveCertificate = (record: Record<string, unknown>) =>
  Object.entries(record).some(
    ([fieldName, value]) =>
      fieldName.startsWith(PRECATUR_CERTIFICATE_FIELD_PREFIX) &&
      value === PRECATUR_POSITIVE_CERTIFICATE_VALUE,
  );

// Devolve os rótulos dos documentos exigidos que ainda não estão na pasta
export const getPrecaturMissingDocuments = ({
  ruleItems,
  record,
  presentDocumentTypes,
  documentTypeLabelByValue,
}: {
  ruleItems: string[];
  record: Record<string, unknown>;
  presentDocumentTypes: Set<string>;
  documentTypeLabelByValue: Map<string, string>;
}): string[] => {
  const missing = new Set<string>();

  for (const ruleItem of ruleItems.filter(isPrecaturDocumentRuleItem)) {
    const key = ruleItem.slice(PRECATUR_DOCUMENT_RULE_PREFIX.length);

    if (key === PRECATUR_FISCAL_MIRROR_IF_POSITIVE_RULE_KEY) {
      if (
        hasPositiveCertificate(record) &&
        !presentDocumentTypes.has(PRECATUR_FISCAL_MIRROR_DOCUMENT_TYPE)
      ) {
        missing.add(
          `${documentTypeLabelByValue.get(PRECATUR_FISCAL_MIRROR_DOCUMENT_TYPE) ?? 'Espelho fiscal'} (há certidão positiva)`,
        );
      }
      continue;
    }

    if (key === PRECATUR_CIVIL_CERTIFICATE_IF_MARRIED_RULE_KEY) {
      if (
        isMarried(record) &&
        !presentDocumentTypes.has(PRECATUR_CIVIL_CERTIFICATE_DOCUMENT_TYPE)
      ) {
        missing.add(
          `${documentTypeLabelByValue.get(PRECATUR_CIVIL_CERTIFICATE_DOCUMENT_TYPE) ?? 'Certidão de casamento'} (cedente casado ou em união estável)`,
        );
      }
      continue;
    }

    if (key === PRECATUR_PRECATORIO_PROCESS_IF_NUMBER_RULE_KEY) {
      // Só dispensa quando se sabe que não há número (direito creditório)
      if (
        record[PRECATUR_HAS_PRECATORIO_NUMBER_KEY] !== false &&
        !presentDocumentTypes.has(PRECATUR_PRECATORIO_PROCESS_DOCUMENT_TYPE)
      ) {
        missing.add(
          documentTypeLabelByValue.get(
            PRECATUR_PRECATORIO_PROCESS_DOCUMENT_TYPE,
          ) ?? 'Processo do precatório',
        );
      }
      continue;
    }

    if (key.endsWith(PRECATUR_ASSIGNOR_PAYMENT_ONLY_RULE_SUFFIX)) {
      const documentType = key.slice(
        0,
        -PRECATUR_ASSIGNOR_PAYMENT_ONLY_RULE_SUFFIX.length,
      );

      if (
        record[PRECATUR_PAYMENT_TYPE_FIELD_NAME] ===
          PRECATUR_ASSIGNOR_PAYMENT_TYPE &&
        !presentDocumentTypes.has(documentType)
      ) {
        missing.add(documentTypeLabelByValue.get(documentType) ?? documentType);
      }
      continue;
    }

    if (!presentDocumentTypes.has(key)) {
      missing.add(documentTypeLabelByValue.get(key) ?? key);
    }
  }

  return [...missing];
};
