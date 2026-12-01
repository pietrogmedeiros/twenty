import { enUS, ptBR } from 'date-fns/locale';
import { FieldMetadataType } from 'twenty-shared/types';

import {
  getTimelineDiffValueText,
  isTimelineDiffValueEmpty,
  type TimelineDiffValueFormatOptions,
} from '@/activities/timeline-activities/utils/getTimelineDiffValueText';
import { DateFormat } from '@/localization/constants/DateFormat';
import { NumberFormat } from '@/localization/constants/NumberFormat';
import { TimeFormat } from '@/localization/constants/TimeFormat';
import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';

const formatOptions: TimelineDiffValueFormatOptions = {
  dateFormat: DateFormat.DAY_FIRST,
  timeFormat: TimeFormat.HOUR_24,
  timeZone: 'America/Sao_Paulo',
  numberFormat: NumberFormat.DOTS_AND_COMMA,
  localeCatalog: enUS,
};

const field = (
  type: FieldMetadataType,
  settings?: Record<string, unknown>,
): FieldMetadataItem =>
  ({
    id: `field-${type}`,
    name: `field${type}`,
    label: `Field ${type}`,
    type,
    settings,
  }) as unknown as FieldMetadataItem;

const text = (
  fieldMetadataItem: FieldMetadataItem,
  value: unknown,
  options: Partial<TimelineDiffValueFormatOptions> = {},
) =>
  getTimelineDiffValueText({
    fieldMetadataItem,
    value,
    formatOptions: { ...formatOptions, ...options },
  });

describe('getTimelineDiffValueText', () => {
  describe('DATE', () => {
    const originalTimeZone = process.env.TZ;

    // O navegador do usuário fica em UTC-3: "2026-11-25" à meia-noite UTC já é
    // dia 24 no horário local. A data do campo não tem fuso e não pode recuar.
    beforeAll(() => {
      process.env.TZ = 'America/Sao_Paulo';
    });

    afterAll(() => {
      process.env.TZ = originalTimeZone;
    });

    it('should not shift a date-only value one day back', () => {
      expect(text(field(FieldMetadataType.DATE), '2026-11-25')).toBe(
        '25 Nov, 2026',
      );
    });

    it('should keep the stored day for a date stored as UTC midnight', () => {
      expect(
        text(field(FieldMetadataType.DATE), '2026-11-25T00:00:00.000Z'),
      ).toBe('25 Nov, 2026');
    });

    it('should follow the user date format', () => {
      expect(
        text(field(FieldMetadataType.DATE), '2026-11-25', {
          dateFormat: DateFormat.YEAR_FIRST,
        }),
      ).toBe('2026 Nov 25');
    });

    it('should follow a custom date format from the field settings', () => {
      expect(
        text(
          field(FieldMetadataType.DATE, {
            displayFormat: 'CUSTOM',
            customUnicodeDateFormat: 'dd/MM/yyyy',
          }),
          '2026-11-25',
        ),
      ).toBe('25/11/2026');
    });

    it('should show an invalid date as it came instead of crashing', () => {
      expect(text(field(FieldMetadataType.DATE), 'not-a-date')).toBe(
        'not-a-date',
      );
    });
  });

  describe('DATE_TIME', () => {
    it('should use the user time zone and time format', () => {
      expect(
        text(field(FieldMetadataType.DATE_TIME), '2026-11-25T15:30:00.000Z'),
      ).toBe('25 Nov, 2026 12:30');
    });

    it('should follow a 12-hour time format', () => {
      expect(
        text(field(FieldMetadataType.DATE_TIME), '2026-11-25T15:30:00.000Z', {
          timeFormat: TimeFormat.HOUR_12,
          timeZone: 'UTC',
        }),
      ).toBe('25 Nov, 2026 3:30 PM');
    });
  });

  describe('NUMBER', () => {
    it('should use the user number format', () => {
      expect(text(field(FieldMetadataType.NUMBER), 1234.5)).toBe('1.234,5');
      expect(
        text(field(FieldMetadataType.NUMBER), 1234.5, {
          numberFormat: NumberFormat.COMMAS_AND_DOT,
        }),
      ).toBe('1,234.5');
    });

    it('should respect the decimals setting', () => {
      expect(
        text(field(FieldMetadataType.NUMBER, { decimals: 0 }), 1234.56),
      ).toBe('1.235');
    });

    it('should show a percentage like the record page', () => {
      expect(
        text(
          field(FieldMetadataType.NUMBER, { type: 'percentage', decimals: 1 }),
          0.125,
        ),
      ).toBe('12,5%');
    });

    it('should show a short number like the record page', () => {
      expect(
        text(field(FieldMetadataType.NUMBER, { type: 'shortNumber' }), 1500000),
      ).toBe('1.5m');
    });

    it('should accept a numeric string', () => {
      expect(text(field(FieldMetadataType.NUMBER), '42')).toBe('42');
    });
  });

  describe('CURRENCY', () => {
    const brl = (amountMicros: number | null) => ({
      amountMicros,
      currencyCode: 'BRL',
    });

    it('should use the short format by default, like the record page', () => {
      expect(text(field(FieldMetadataType.CURRENCY), brl(1_500_000_000))).toBe(
        'R$ 1.5k',
      );
    });

    it('should use the full format with the field decimals', () => {
      expect(
        text(
          field(FieldMetadataType.CURRENCY, { format: 'full', decimals: 2 }),
          brl(1_500_250_000),
          { localeCatalog: ptBR },
        ),
      ).toBe('R$ 1.500,25');
    });

    it('should leave a currency without amount to the empty check', () => {
      expect(text(field(FieldMetadataType.CURRENCY), brl(null))).toBe(
        undefined,
      );
    });
  });

  it('should leave complex types to the field display component', () => {
    expect(
      text(field(FieldMetadataType.LINKS), { primaryLinkUrl: 'x' }),
    ).toBeUndefined();
  });
});

describe('isTimelineDiffValueEmpty', () => {
  it('should treat a currency without amount as empty', () => {
    expect(
      isTimelineDiffValueEmpty(
        { amountMicros: null, currencyCode: 'BRL' },
        FieldMetadataType.CURRENCY,
      ),
    ).toBe(true);
    expect(
      isTimelineDiffValueEmpty(
        { currencyCode: 'BRL' },
        FieldMetadataType.CURRENCY,
      ),
    ).toBe(true);
  });

  it('should not treat a zero amount as empty', () => {
    expect(
      isTimelineDiffValueEmpty(
        { amountMicros: 0, currencyCode: 'BRL' },
        FieldMetadataType.CURRENCY,
      ),
    ).toBe(false);
  });

  it('should treat blank values as empty', () => {
    expect(isTimelineDiffValueEmpty(null)).toBe(true);
    expect(isTimelineDiffValueEmpty('')).toBe(true);
    expect(isTimelineDiffValueEmpty([])).toBe(true);
    expect(
      isTimelineDiffValueEmpty({ primaryLinkUrl: '', secondaryLinks: [] }),
    ).toBe(true);
    expect(isTimelineDiffValueEmpty(false)).toBe(false);
    expect(isTimelineDiffValueEmpty(0)).toBe(false);
  });
});
