// Precatur: a "pasta do processo" é o conjunto de anexos do Precatório.
// Cards ligados a ele (Negociação, Análise, Pós-Compra...) mostram e gravam lá.
export const PRECATUR_DOCUMENT_FOLDER_OBJECT_NAME = 'precatorio';

export const PRECATUR_DOCUMENT_FOLDER_RELATION_FIELD_NAME = 'precatorio';

// Campo custom no objeto attachment (SELECT) criado por criar-pasta-documentos.mjs
export const PRECATUR_DOCUMENT_TYPE_FIELD_NAME = 'tipoDocumento';

// Itens de regra de etapa que exigem documento em vez de campo:
// "documento:<VALOR do tipoDocumento>"
export const PRECATUR_DOCUMENT_RULE_PREFIX = 'documento:';

export const PRECATUR_FISCAL_MIRROR_DOCUMENT_TYPE = 'ESPELHO_FISCAL';

// Regra condicional pedida pelo jurídico: certidão positiva exige espelho fiscal
export const PRECATUR_FISCAL_MIRROR_IF_POSITIVE_RULE_KEY =
  'ESPELHO_FISCAL_SE_CERTIDAO_POSITIVA';

export const PRECATUR_CERTIFICATE_FIELD_PREFIX = 'situacaoCertidao';

export const PRECATUR_POSITIVE_CERTIFICATE_VALUE = 'POSITIVA';

export const PRECATUR_CIVIL_CERTIFICATE_DOCUMENT_TYPE = 'CERTIDAO_CIVIL';

// Regra condicional: cedente casado ou em união estável exige a certidão de
// casamento (o estado civil fica na Negociação, campo "estadoCivil")
export const PRECATUR_CIVIL_CERTIFICATE_IF_MARRIED_RULE_KEY =
  'CERTIDAO_CIVIL_SE_CASADO';

export const PRECATUR_CIVIL_STATUS_FIELD_NAME = 'estadoCivil';

export const PRECATUR_MARRIED_CIVIL_STATUSES: readonly string[] = [
  'CASADO',
  'UNIAO_ESTAVEL',
];

export const PRECATUR_PRECATORIO_PROCESS_DOCUMENT_TYPE = 'PROCESSO_PRECATORIO';

// Regra condicional pedida pelo jurídico: direito creditório (crédito que ainda
// não tem Nº de precatório, nem no Precatório ligado nem na Negociação) entra
// no Due sem o processo do precatório
export const PRECATUR_PRECATORIO_PROCESS_IF_NUMBER_RULE_KEY =
  'PROCESSO_PRECATORIO_SE_TEM_NUMERO';

export const PRECATUR_PRECATORIO_NUMBER_FIELD_NAME = 'numeroPrecatorio';

// Valor calculado (não é campo do objeto): quem valida grava aqui se o caso já
// tem Nº de precatório. Sem ele, o processo é cobrado (lado seguro)
export const PRECATUR_HAS_PRECATORIO_NUMBER_KEY = '__temNumeroPrecatorio';

// Regra condicional do Pagamento (10/12/2026): "documento:<TIPO>_SE_AO_CEDENTE"
// exige o documento só no pagamento ao cedente (o recebimento do ente, que
// também passa pela etapa "Pago" na ordem, fica livre)
export const PRECATUR_ASSIGNOR_PAYMENT_ONLY_RULE_SUFFIX = '_SE_AO_CEDENTE';

export const PRECATUR_PAYMENT_TYPE_FIELD_NAME = 'tipo';

export const PRECATUR_ASSIGNOR_PAYMENT_TYPE = 'PAGAMENTO_AO_CEDENTE';
