import { i18n } from '@lingui/core';
import { I18nProvider } from '@lingui/react';
import { render } from '@testing-library/react';
import { enUS } from 'date-fns/locale';
import { type ReactNode } from 'react';
import { FieldMetadataType } from 'twenty-shared/types';

import { EventFieldDiff } from '@/activities/timeline-activities/rows/main-object/components/EventFieldDiff';
import { DateFormat } from '@/localization/constants/DateFormat';
import { NumberFormat } from '@/localization/constants/NumberFormat';
import { TimeFormat } from '@/localization/constants/TimeFormat';
import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';

jest.mock(
  '@/activities/timeline-activities/hooks/useTimelineDiffValueFormatOptions',
  () => ({
    useTimelineDiffValueFormatOptions: () => ({
      dateFormat: 'd MMM, yyyy',
      timeFormat: 'HH:mm',
      timeZone: 'UTC',
      numberFormat: 'DOTS_AND_COMMA',
      localeCatalog: jest.requireActual('date-fns/locale').enUS,
    }),
  }),
);

// O componente padrão do campo só entra para tipos complexos; se aparecer aqui,
// é porque o lado "vazio" caiu nele (e ficaria em branco na tela).
jest.mock(
  '@/activities/timeline-activities/rows/main-object/components/EventFieldDiffValue',
  () => ({
    EventFieldDiffValue: () => <span>FIELD_DISPLAY</span>,
  }),
);

jest.mock(
  '@/activities/timeline-activities/rows/main-object/components/EventFieldDiffValueEffect',
  () => ({
    EventFieldDiffValueEffect: () => null,
  }),
);

const mainObjectMetadataItem = {
  nameSingular: 'negociacao',
} as unknown as EnrichedObjectMetadataItem;

const currencyFieldMetadataItem = {
  id: 'field-valor',
  name: 'valorOfertado',
  label: 'Valor ofertado',
  type: FieldMetadataType.CURRENCY,
  settings: { format: 'full', decimals: 2 },
} as unknown as FieldMetadataItem;

const renderWithI18n = (node: ReactNode) =>
  render(<I18nProvider i18n={i18n}>{node}</I18nProvider>);

describe('EventFieldDiff', () => {
  // Garante que o mock acima usa os mesmos valores dos enums reais.
  it('mock format options match the real enums', () => {
    expect(DateFormat.DAY_FIRST).toBe('d MMM, yyyy');
    expect(TimeFormat.HOUR_24).toBe('HH:mm');
    expect(NumberFormat.DOTS_AND_COMMA).toBe('DOTS_AND_COMMA');
    expect(enUS.code).toBe('en-US');
  });

  // Primeiro preenchimento de moeda: o "antes" chega como
  // { amountMicros: null, currencyCode: 'BRL' } e deve aparecer "Empty".
  it('shows "Empty" before the first currency value', () => {
    const { container } = renderWithI18n(
      <EventFieldDiff
        fieldDiff={{
          before: { amountMicros: null, currencyCode: 'BRL' },
          after: { amountMicros: 1_500_250_000, currencyCode: 'BRL' },
        }}
        mainObjectMetadataItem={mainObjectMetadataItem}
        fieldMetadataItem={currencyFieldMetadataItem}
        diffArtificialRecordStoreId="diff-1"
      />,
    );

    expect(container).toHaveTextContent('Valor ofertado:Empty→R$ 1.500,25');
    expect(container).not.toHaveTextContent('FIELD_DISPLAY');
  });

  it('shows "Empty" after a currency value is cleared', () => {
    const { container } = renderWithI18n(
      <EventFieldDiff
        fieldDiff={{
          before: { amountMicros: 1_500_250_000, currencyCode: 'BRL' },
          after: { amountMicros: null, currencyCode: 'BRL' },
        }}
        mainObjectMetadataItem={mainObjectMetadataItem}
        fieldMetadataItem={currencyFieldMetadataItem}
        diffArtificialRecordStoreId="diff-2"
      />,
    );

    expect(container).toHaveTextContent('Valor ofertado:R$ 1.500,25→Empty');
    expect(container).not.toHaveTextContent('FIELD_DISPLAY');
  });
});
