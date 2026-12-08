// Precatur: a pasta do processo é o conjunto de anexos do Precatório; cards
// ligados a ele (campo "precatorio") mostram e gravam lá
export const PRECATUR_DOCUMENT_FOLDER = {
  folderObjectName: 'precatorio',
  folderRelationFieldName: 'precatorio',
  // Campo SELECT custom no objeto attachment (criar-pasta-documentos.mjs)
  documentTypeFieldName: 'tipoDocumento',
  // Item de regra de etapa que exige documento: "documento:<tipo>"
  ruleItemPrefix: 'documento:',
  fiscalMirrorIfPositiveRuleKey: 'ESPELHO_FISCAL_SE_CERTIDAO_POSITIVA',
  fiscalMirrorDocumentType: 'ESPELHO_FISCAL',
  certificateFieldPrefix: 'situacaoCertidao',
  positiveCertificateValue: 'POSITIVA',
  // Cedente casado ou em união estável exige a certidão de casamento (o estado
  // civil fica na Negociação)
  civilCertificateIfMarriedRuleKey: 'CERTIDAO_CIVIL_SE_CASADO',
  civilCertificateDocumentType: 'CERTIDAO_CIVIL',
  civilStatusFieldName: 'estadoCivil',
  marriedCivilStatuses: ['CASADO', 'UNIAO_ESTAVEL'],
  // Direito creditório (ainda sem Nº de precatório, nem no Precatório ligado
  // nem na Negociação) dispensa o processo do precatório
  precatorioProcessIfNumberRuleKey: 'PROCESSO_PRECATORIO_SE_TEM_NUMERO',
  precatorioProcessDocumentType: 'PROCESSO_PRECATORIO',
  precatorioNumberFieldName: 'numeroPrecatorio',
  // A análise jurídica é quem tem as regras de documentos (a etapa de aprovação
  // entra como "próxima etapa": PRECATUR_STAGE_RULE_APPROVAL_STAGE)
  analysisObjectName: 'analiseJuridica',
  analysisStageFieldName: 'status',
  dealObjectName: 'negociacao',
} as const;
