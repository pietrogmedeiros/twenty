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

// Documento exigido que ainda não está na pasta: o tipo (valor do campo
// "tipoDocumento" do anexo) e o rótulo mostrado ao usuário
export type PrecaturMissingDocument = {
  documentType: string;
  label: string;
};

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

// Documentos exigidos que ainda não estão na pasta, na ordem da regra (um por
// rótulo, como antes)
export const getPrecaturMissingDocumentItems = ({
  ruleItems,
  record,
  presentDocumentTypes,
  documentTypeLabelByValue,
}: {
  ruleItems: string[];
  record: Record<string, unknown>;
  presentDocumentTypes: Set<string>;
  documentTypeLabelByValue: Map<string, string>;
}): PrecaturMissingDocument[] => {
  const missing = new Map<string, PrecaturMissingDocument>();

  const add = (documentType: string, label: string) => {
    if (!missing.has(label)) {
      missing.set(label, { documentType, label });
    }
  };

  for (const ruleItem of ruleItems.filter(isPrecaturDocumentRuleItem)) {
    const key = ruleItem.slice(PRECATUR_DOCUMENT_RULE_PREFIX.length);

    if (key === PRECATUR_FISCAL_MIRROR_IF_POSITIVE_RULE_KEY) {
      if (
        hasPositiveCertificate(record) &&
        !presentDocumentTypes.has(PRECATUR_FISCAL_MIRROR_DOCUMENT_TYPE)
      ) {
        add(
          PRECATUR_FISCAL_MIRROR_DOCUMENT_TYPE,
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
        add(
          PRECATUR_CIVIL_CERTIFICATE_DOCUMENT_TYPE,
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
        add(
          PRECATUR_PRECATORIO_PROCESS_DOCUMENT_TYPE,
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
        add(
          documentType,
          documentTypeLabelByValue.get(documentType) ?? documentType,
        );
      }
      continue;
    }

    if (!presentDocumentTypes.has(key)) {
      add(key, documentTypeLabelByValue.get(key) ?? key);
    }
  }

  return [...missing.values()];
};

// Devolve os rótulos dos documentos exigidos que ainda não estão na pasta
export const getPrecaturMissingDocuments = (
  args: Parameters<typeof getPrecaturMissingDocumentItems>[0],
): string[] =>
  getPrecaturMissingDocumentItems(args).map((document) => document.label);
