// Precatur: modo migração. Enquanto o script de migração do Bitrix roda, as
// automações e travas da Precatur deixam passar o que ele grava (registros
// antigos já chegam na etapa final, com as datas e decisões do Bitrix).
// Liga com um registro em configuracaoPrecatur: chave MODO_MIGRACAO,
// valor { "ativoAte": "<ISO>" }. O script renova o prazo a cada lote; se ele
// parar, o modo desliga sozinho quando o prazo vence.
export const PRECATUR_MIGRATION_MODE = {
  settingsObjectName: 'configuracaoPrecatur',
  settingKey: 'MODO_MIGRACAO',
  // Uma consulta a cada 10 s por workspace basta: o prazo é de minutos
  cacheTtlMs: 10_000,
} as const;
