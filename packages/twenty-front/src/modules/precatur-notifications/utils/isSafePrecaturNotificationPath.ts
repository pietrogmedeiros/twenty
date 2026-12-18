import { isDefined } from 'twenty-shared/utils';

const hasControlCharacterOrBackslash = (text: string) =>
  [...text].some((character) => {
    const code = character.charCodeAt(0);

    return code < 32 || code === 127 || character === '\\';
  });

// Só caminhos internos do CRM ("/objeto/..."). "//site", "/\site" e
// "/<tab>/site" o navegador entenderia como outro endereço.
export const isSafePrecaturNotificationPath = (
  caminho: string | null,
): caminho is string => {
  if (
    !isDefined(caminho) ||
    !caminho.startsWith('/') ||
    caminho.startsWith('//') ||
    hasControlCharacterOrBackslash(caminho)
  ) {
    return false;
  }

  try {
    return (
      new URL(caminho, window.location.origin).origin === window.location.origin
    );
  } catch {
    return false;
  }
};
