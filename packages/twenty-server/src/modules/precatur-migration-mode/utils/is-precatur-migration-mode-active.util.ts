import { isDefined } from 'twenty-shared/utils';

// valor do registro MODO_MIGRACAO: { ativoAte: '<ISO>' }. Qualquer outra coisa
// (vazio, data inválida, prazo vencido) conta como desligado.
export const isPrecaturMigrationModeActive = (
  value: unknown,
  now: Date,
): boolean => {
  if (!isDefined(value) || typeof value !== 'object') {
    return false;
  }

  const activeUntil = (value as { ativoAte?: unknown }).ativoAte;

  if (typeof activeUntil !== 'string') {
    return false;
  }

  const activeUntilTime = new Date(activeUntil).getTime();

  return !Number.isNaN(activeUntilTime) && activeUntilTime > now.getTime();
};
