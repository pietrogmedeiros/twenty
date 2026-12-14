import { useCallback, useContext } from 'react';
import { ThemeContext } from 'twenty-ui/theme-constants';
import { stringToThemeColorP3String } from 'twenty-ui/utilities';

// Cor de cada pessoa no chat (como no Bitrix): a mesma família de cor do
// avatar dela, no tom de texto legível (variante 11) no tema claro e no escuro
export const usePrecaturChatMemberColor = () => {
  const { theme } = useContext(ThemeContext);

  return useCallback(
    (seed: string | null | undefined) =>
      stringToThemeColorP3String({
        string: seed ?? '',
        variant: 11,
        theme,
      }),
    [theme],
  );
};
