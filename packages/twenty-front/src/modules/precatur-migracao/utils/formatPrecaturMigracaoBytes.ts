const UNITS = ['B', 'KB', 'MB', 'GB', 'TB'];

export const formatPrecaturMigracaoBytes = (bytes: number) => {
  if (!Number.isFinite(bytes) || bytes <= 0) {
    return '0 B';
  }

  const exponent = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    UNITS.length - 1,
  );
  const value = bytes / 1024 ** exponent;

  return `${value.toLocaleString('pt-BR', {
    maximumFractionDigits: exponent === 0 ? 0 : 1,
  })} ${UNITS[exponent]}`;
};
