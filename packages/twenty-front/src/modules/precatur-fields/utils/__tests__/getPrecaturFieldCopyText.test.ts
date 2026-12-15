import { getPrecaturFieldCopyText } from '@/precatur-fields/utils/getPrecaturFieldCopyText';
import { FieldMetadataType } from '~/generated-metadata/graphql';
import { formatNumber } from '~/utils/format/formatNumber';
import { NumberFormat } from '@/localization/constants/NumberFormat';

const brFormat = (value: number, options?: { decimals?: number }) =>
  formatNumber(value, { format: NumberFormat.DOTS_AND_COMMA, ...options });

const field = (
  type: FieldMetadataType,
  fieldName = 'campo',
  settings: { type?: string; decimals?: number } | null = null,
) => ({ type, metadata: { fieldName, settings } });

const copy = (definition: ReturnType<typeof field>, fieldValue: unknown) =>
  getPrecaturFieldCopyText({
    fieldDefinition: definition,
    fieldValue,
    formatNumber: brFormat,
  });

describe('getPrecaturFieldCopyText', () => {
  it('copia o texto sem espaços nas pontas; vazio não tem botão', () => {
    expect(
      copy(field(FieldMetadataType.TEXT), ' 0824371-92.2023.8.20.5001 '),
    ).toBe('0824371-92.2023.8.20.5001');
    expect(copy(field(FieldMetadataType.TEXT), '   ')).toBeNull();
    expect(copy(field(FieldMetadataType.TEXT), null)).toBeNull();
  });

  it('copia o número como aparece na tela (formato do usuário)', () => {
    expect(
      copy(field(FieldMetadataType.NUMBER, 'n', { decimals: 2 }), 1234.5),
    ).toBe('1.234,5');
    expect(copy(field(FieldMetadataType.NUMBER), null)).toBeNull();
    expect(copy(field(FieldMetadataType.NUMBER), 'abc')).toBeNull();
  });

  it('percentual aparece multiplicado por 100 com %', () => {
    expect(
      copy(
        field(FieldMetadataType.NUMBER, 'p', {
          type: 'percentage',
          decimals: 0,
        }),
        0.3,
      ),
    ).toBe('30%');
  });

  it('ano sai sem separador de milhar', () => {
    expect(copy(field(FieldMetadataType.NUMBER, 'anoPagadorEnte'), 2029)).toBe(
      '2029',
    );
  });

  it('moeda sai sem o símbolo, com 2 casas quando o campo não define', () => {
    expect(
      copy(field(FieldMetadataType.CURRENCY), {
        amountMicros: '1234560000',
        currencyCode: 'BRL',
      }),
    ).toBe('1.234,56');
    expect(
      copy(field(FieldMetadataType.CURRENCY, 'v', { decimals: 0 }), {
        amountMicros: 58_000_000_000,
        currencyCode: 'BRL',
      }),
    ).toBe('58.000');
    expect(
      copy(field(FieldMetadataType.CURRENCY), {
        amountMicros: null,
        currencyCode: 'BRL',
      }),
    ).toBeNull();
  });

  it('telefone leva o código do país; e-mail o principal', () => {
    expect(
      copy(field(FieldMetadataType.PHONES), {
        primaryPhoneCallingCode: '+55',
        primaryPhoneNumber: '27999990000',
      }),
    ).toBe('+5527999990000');
    expect(
      copy(field(FieldMetadataType.PHONES), { primaryPhoneNumber: '' }),
    ).toBeNull();
    expect(
      copy(field(FieldMetadataType.EMAILS), { primaryEmail: 'a@b.com' }),
    ).toBe('a@b.com');
  });

  it('outros tipos não têm botão', () => {
    expect(copy(field(FieldMetadataType.SELECT), 'X')).toBeNull();
    expect(copy(field(FieldMetadataType.BOOLEAN), true)).toBeNull();
  });
});
