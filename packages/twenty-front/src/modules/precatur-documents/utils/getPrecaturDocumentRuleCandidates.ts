import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { PRECATUR_DOCUMENT_FOLDER } from '@/precatur-documents/constants/PrecaturDocumentFolder';
import { type PrecaturStageRuleCandidate } from '@/precatur-stage-rules/types/PrecaturStageRuleCandidate';
import { t } from '@lingui/core/macro';
import { CoreObjectNameSingular } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

// Documentos que a etapa pode exigir: um por tipo de documento, mais a regra
// condicional "espelho fiscal se houver certidão positiva" quando o objeto
// tem campos de certidão
export const getPrecaturDocumentRuleCandidates = (
  objectMetadataItems: EnrichedObjectMetadataItem[],
  selectedObject: EnrichedObjectMetadataItem | undefined,
): PrecaturStageRuleCandidate[] => {
  if (!isDefined(selectedObject)) {
    return [];
  }

  const documentTypeField = objectMetadataItems
    .find((item) => item.nameSingular === CoreObjectNameSingular.Attachment)
    ?.fields.find(
      (field) =>
        field.name === PRECATUR_DOCUMENT_FOLDER.documentTypeFieldName &&
        field.isActive,
    );

  const hasFolder =
    selectedObject.nameSingular === PRECATUR_DOCUMENT_FOLDER.folderObjectName ||
    selectedObject.fields.some(
      (field) =>
        field.name === PRECATUR_DOCUMENT_FOLDER.folderRelationFieldName,
    );

  if (!isDefined(documentTypeField) || !hasFolder) {
    return [];
  }

  const typeCandidates = [...(documentTypeField.options ?? [])]
    .sort((optionA, optionB) => optionA.position - optionB.position)
    .map((option) => ({
      id: `${PRECATUR_DOCUMENT_FOLDER.ruleItemPrefix}${option.value}`,
      name: `${PRECATUR_DOCUMENT_FOLDER.ruleItemPrefix}${option.value}`,
      label: `Documento: ${option.label}`,
    }));

  const hasCertificateFields = selectedObject.fields.some((field) =>
    field.name.startsWith('situacaoCertidao'),
  );

  // Estado civil fica na Negociação: vale para ela e para o que se liga a ela
  const hasCivilStatus =
    selectedObject.nameSingular === PRECATUR_DOCUMENT_FOLDER.dealObjectName ||
    selectedObject.fields.some(
      (field) => field.name === PRECATUR_DOCUMENT_FOLDER.dealObjectName,
    );

  const fiscalMirrorRuleItem = `${PRECATUR_DOCUMENT_FOLDER.ruleItemPrefix}${PRECATUR_DOCUMENT_FOLDER.fiscalMirrorIfPositiveRuleKey}`;
  const precatorioProcessRuleItem = `${PRECATUR_DOCUMENT_FOLDER.ruleItemPrefix}${PRECATUR_DOCUMENT_FOLDER.precatorioProcessIfNumberRuleKey}`;
  const civilCertificateRuleItem = `${PRECATUR_DOCUMENT_FOLDER.ruleItemPrefix}${PRECATUR_DOCUMENT_FOLDER.civilCertificateIfMarriedRuleKey}`;

  // Pagamento: exigir o documento só no pagamento ao cedente (o recebimento
  // do ente também passa por "Pago" na ordem das etapas). O servidor entende
  // o sufixo "_SE_AO_CEDENTE" (get-precatur-missing-documents.util.ts)
  const assignorPaymentCandidates =
    selectedObject.nameSingular === 'pagamento'
      ? typeCandidates.map((candidate) => ({
          id: `${candidate.id}_SE_AO_CEDENTE`,
          name: `${candidate.name}_SE_AO_CEDENTE`,
          label: `${candidate.label} (só pagamento ao cedente)`,
        }))
      : [];

  return [
    ...typeCandidates,
    ...assignorPaymentCandidates,
    // Análise ligada à Negociação/Precatório, onde fica o Nº do precatório
    ...(hasCivilStatus
      ? [
          {
            id: precatorioProcessRuleItem,
            name: precatorioProcessRuleItem,
            label: t`Document: Precatório process (only if there is a precatório number)`,
          },
        ]
      : []),
    ...(hasCertificateFields
      ? [
          {
            id: fiscalMirrorRuleItem,
            name: fiscalMirrorRuleItem,
            label: 'Documento: Espelho fiscal (se houver certidão positiva)',
          },
        ]
      : []),
    ...(hasCivilStatus
      ? [
          {
            id: civilCertificateRuleItem,
            name: civilCertificateRuleItem,
            label: t`Document: Marriage certificate (if married or in a common-law union)`,
          },
        ]
      : []),
  ];
};
