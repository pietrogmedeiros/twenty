import { useContext, useMemo } from 'react';

import { type TimelineDiffValueFormatOptions } from '@/activities/timeline-activities/utils/getTimelineDiffValueText';
import { useDateTimeFormat } from '@/localization/hooks/useDateTimeFormat';
import { useNumberFormat } from '@/localization/hooks/useNumberFormat';
import { useAtomStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomStateValue';
import { UserContext } from '@/users/contexts/UserContext';
import { dateLocaleState } from '~/localization/states/dateLocaleState';

// Mesmas preferências que os campos da página do registro usam (DateDisplay,
// DateTimeDisplay, NumberFieldDisplay, CurrencyDisplay), para o Histórico mostrar
// o mesmo texto. Sem UserContext acima, cai nas preferências do membro.
export const useTimelineDiffValueFormatOptions =
  (): TimelineDiffValueFormatOptions => {
    const userContext = useContext(UserContext);
    const memberDateTimeFormat = useDateTimeFormat();
    const { numberFormat } = useNumberFormat();
    const { localeCatalog } = useAtomStateValue(dateLocaleState);

    const dateFormat =
      userContext.dateFormat ?? memberDateTimeFormat.dateFormat;
    const timeFormat =
      userContext.timeFormat ?? memberDateTimeFormat.timeFormat;
    const timeZone = userContext.timeZone ?? memberDateTimeFormat.timeZone;

    return useMemo(
      () => ({
        dateFormat,
        timeFormat,
        timeZone,
        numberFormat,
        localeCatalog,
      }),
      [dateFormat, timeFormat, timeZone, numberFormat, localeCatalog],
    );
  };
