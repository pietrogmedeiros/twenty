// Item de regra de etapa que exige um campo da NEGOCIAÇÃO ligada ao registro
// (ex.: "negociacao:aceite" na regra da Due da Análise Jurídica, 10/12/2026).
// Só vale para objetos com o campo "negociacao" (muitos para um).
export const PRECATUR_STAGE_RULE_DEAL_ITEM_PREFIX = 'negociacao:';

export const PRECATUR_STAGE_RULE_DEAL_OBJECT_NAME = 'negociacao';

// Onde o validador guarda a negociação ligada dentro do registro avaliado
export const PRECATUR_STAGE_RULE_LINKED_DEAL_KEY = '__negociacao';
