import { parsePrecaturNumberText } from '@/precatur-fields/utils/parsePrecaturNumberText';

// Precatur: o valor gravado abre no formato do usuário ("1,125", não
// "1.125"). Com ponto, uma edição como "2.125" seria lida como milhar e
// gravaria 2125. Só número simples com ponto decimal muda; notação científica
// ("1.5e-7") fica como está
export const formatPrecaturPersistedNumberText = (
  persistedText: string,
  radix: string,
): string =>
  /^-?\d+\.\d+$/.test(persistedText)
    ? persistedText.replace('.', radix)
    : persistedText;

// Texto do campo de número na hora de gravar: "12,5" → 12.5; "58.000" →
// 58000; "R$ 1.234,56" → 1234.56. Abriu e fechou sem mudar: grava exatamente
// o valor que já estava. Texto que não dá para ler segue a conversão original
export const normalizePrecaturNumberFieldText = ({
  text,
  persistedText,
  radix,
}: {
  text: string;
  persistedText: string;
  radix: string;
}): string => {
  if (text.trim() === '') {
    return text;
  }

  if (
    text === persistedText ||
    text === formatPrecaturPersistedNumberText(persistedText, radix)
  ) {
    return persistedText;
  }

  return parsePrecaturNumberText(text, radix) ?? text;
};
