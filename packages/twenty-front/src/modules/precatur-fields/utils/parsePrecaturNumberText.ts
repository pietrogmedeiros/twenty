// Precatur: número colado de qualquer lugar (planilha, PDF, e-mail ou a própria
// tela do CRM) vira o texto "1234.56" que o campo grava. Aceita 1.234,56 ·
// 1,234.56 · R$ 58.000 · 1234,5 · 12,5% · -1.000,00 · (1.000,00).
// Com um separador só, seguido de exatamente 3 dígitos ("58.000" ou "58,000"),
// vale o formato do usuário: igual à vírgula/ponto decimal dele é decimal,
// senão é separador de milhar ("0.125" continua decimal).
// Na dúvida, devolve null (melhor recusar do que gravar número errado): texto
// com mais de um número ("1.000 em 12/2026"), milhar mal agrupado ("1.234.5"),
// notação científica, sinal fora do lugar.
const CURRENCY_PREFIX = /^(R\$|US\$|\$|€|BRL|USD)/i;
const MINUS_SIGNS = /^[-−]/;

export const parsePrecaturNumberText = (
  text: string,
  radix: string,
): string | null => {
  // Espaços: nas pontas, junto do sinal/moeda/%, e como milhar ("1 234,56");
  // qualquer outro espaço no meio ("1.000 2") recusa
  let body = text
    .replace(/[  \t]/g, ' ')
    .trim()
    .replace(/^(\(?)\s*([-−]?)\s*(R\$|US\$|\$|€|BRL|USD)?\s*/i, '$1$2$3')
    .replace(/\s*(%?)\s*(\)?)$/, '$1$2')
    .replace(/(\d) (?=\d{3}(?!\d))/g, '$1');

  if (/\s/.test(body)) {
    return null;
  }

  let isNegative = false;

  if (/^\(.*\)$/.test(body)) {
    isNegative = true;
    body = body.slice(1, -1);
  }

  // Sinal antes ou depois do símbolo da moeda: "-R$ 10" ou "R$ -10"
  if (MINUS_SIGNS.test(body)) {
    isNegative = !isNegative;
    body = body.replace(MINUS_SIGNS, '');
  }

  const hasCurrencyPrefix = CURRENCY_PREFIX.test(body);

  body = body.replace(CURRENCY_PREFIX, '');

  if (hasCurrencyPrefix && !isNegative && MINUS_SIGNS.test(body)) {
    isNegative = !isNegative;
    body = body.replace(MINUS_SIGNS, '');
  }

  body = body.replace(/%$/, '');

  if (!/^(\d[\d.,]*|[.,]\d+)$/.test(body)) {
    return null;
  }

  const lastDot = body.lastIndexOf('.');
  const lastComma = body.lastIndexOf(',');

  let decimalSeparator: string | null = null;

  if (lastDot >= 0 && lastComma >= 0) {
    decimalSeparator = lastDot > lastComma ? '.' : ',';
  } else if (lastDot >= 0 || lastComma >= 0) {
    const separator = lastDot >= 0 ? '.' : ',';
    const occurrences = body.split(separator).length - 1;
    const digitsAfter = body.length - body.lastIndexOf(separator) - 1;
    const startsWithZero = body.startsWith('0') || body.startsWith(separator);

    if (occurrences === 1) {
      decimalSeparator =
        digitsAfter !== 3 || separator === radix || startsWithZero
          ? separator
          : null;
    }
  }

  if (
    decimalSeparator !== null &&
    body.split(decimalSeparator).length - 1 > 1
  ) {
    return null;
  }

  const decimalIndex =
    decimalSeparator === null ? -1 : body.lastIndexOf(decimalSeparator);
  const integerPart = decimalIndex >= 0 ? body.slice(0, decimalIndex) : body;
  const decimalPart = decimalIndex >= 0 ? body.slice(decimalIndex + 1) : '';

  if (!/^\d*$/.test(decimalPart)) {
    return null;
  }

  // Parte inteira: só dígitos, ou grupos de 3 com um único tipo de separador
  // de milhar (o que não é o decimal)
  if (/[.,]/.test(integerPart)) {
    const thousandsSeparator = integerPart.includes('.') ? '.' : ',';
    const escaped = thousandsSeparator === '.' ? '\\.' : ',';
    const grouping = new RegExp(`^\\d{1,3}(${escaped}\\d{3})+$`);

    if (
      thousandsSeparator === decimalSeparator ||
      !grouping.test(integerPart)
    ) {
      return null;
    }
  }

  const integerDigits = integerPart.replace(/[.,]/g, '') || '0';
  const result = `${isNegative ? '-' : ''}${integerDigits}${
    decimalPart.length > 0 ? `.${decimalPart}` : ''
  }`;

  return Number.isFinite(Number(result)) ? result : null;
};

// Texto "1234.56" no formato do usuário, com milhar ("1.234,56"): é o que o
// botão de copiar do campo de moeda leva para a área de transferência
export const formatPrecaturNumberTextForCopy = (
  value: string,
  thousandsSeparator: string,
  radix: string,
): string => {
  const match = /^(-?)(\d*)(?:\.(\d*))?$/.exec(value.trim());

  if (match === null || value.trim() === '') {
    return value;
  }

  const [, sign, integerDigits, decimalDigits] = match;
  const groupedInteger = (integerDigits || '0').replace(
    /\B(?=(\d{3})+(?!\d))/g,
    thousandsSeparator,
  );

  return `${sign}${groupedInteger}${
    decimalDigits !== undefined && decimalDigits.length > 0
      ? `${radix}${decimalDigits}`
      : ''
  }`;
};
