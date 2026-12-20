import { getPrecaturStageMoveItemStates } from '@/precatur-stage-move/utils/getPrecaturStageMoveItemStates';
import { FieldMetadataType, RelationType } from 'twenty-shared/types';

const RECORD_FIELDS = [
  { name: 'valorCedente', type: FieldMetadataType.CURRENCY },
  { name: 'dadosBancarios', type: FieldMetadataType.TEXT },
  { name: 'confirmacaoDiretor', type: FieldMetadataType.BOOLEAN },
  {
    name: 'cedente',
    type: FieldMetadataType.RELATION,
    relation: { type: RelationType.MANY_TO_ONE },
  },
] as Parameters<typeof getPrecaturStageMoveItemStates>[0]['recordFields'];

const DEAL_FIELDS = [
  { name: 'aceite', type: FieldMetadataType.BOOLEAN },
] as Parameters<typeof getPrecaturStageMoveItemStates>[0]['dealFields'];

describe('getPrecaturStageMoveItemStates', () => {
  it('should mark record fields done by the draft, like the server', () => {
    const states = getPrecaturStageMoveItemStates({
      items: [
        { kind: 'field', name: 'valorCedente', label: 'Valor Cedente' },
        { kind: 'field', name: 'dadosBancarios', label: 'Dados Bancários' },
        {
          kind: 'field',
          name: 'confirmacaoDiretor',
          label: 'Confirmação diretor',
        },
        { kind: 'field', name: 'cedente', label: 'Cedente' },
      ],
      recordFields: RECORD_FIELDS,
      dealFields: DEAL_FIELDS,
      draftRecord: {
        valorCedente: { amountMicros: 10_000_000, currencyCode: 'BRL' },
        dadosBancarios: '   ',
        confirmacaoDiretor: false,
        cedente: { id: 'person-id' },
      },
      draftDeal: null,
      missingDocumentTypes: new Set(),
    });

    expect(states.map((state) => state.isDone)).toEqual([
      true,
      false,
      false,
      true,
    ]);
  });

  it('should read the relation by its foreign key too', () => {
    const [state] = getPrecaturStageMoveItemStates({
      items: [{ kind: 'field', name: 'cedente', label: 'Cedente' }],
      recordFields: RECORD_FIELDS,
      dealFields: DEAL_FIELDS,
      draftRecord: { cedenteId: 'person-id', cedente: null },
      draftDeal: null,
      missingDocumentTypes: new Set(),
    });

    expect(state.isDone).toBe(true);
  });

  it('should read deal items from the deal draft and documents from the last server check', () => {
    const states = getPrecaturStageMoveItemStates({
      items: [
        { kind: 'dealField', name: 'aceite', label: 'Aceite' },
        { kind: 'document', name: 'CALCULO', label: 'Cálculo' },
        { kind: 'document', name: 'PARECER', label: 'Parecer' },
      ],
      recordFields: RECORD_FIELDS,
      dealFields: DEAL_FIELDS,
      draftRecord: { aceite: false },
      draftDeal: { aceite: true },
      missingDocumentTypes: new Set(['PARECER']),
    });

    expect(states.map((state) => state.isDone)).toEqual([true, true, false]);
  });

  it('should keep an unknown field pending', () => {
    const [state] = getPrecaturStageMoveItemStates({
      items: [{ kind: 'field', name: 'sumiu', label: 'Sumiu' }],
      recordFields: RECORD_FIELDS,
      dealFields: DEAL_FIELDS,
      draftRecord: { sumiu: 'x' },
      draftDeal: null,
      missingDocumentTypes: new Set(),
    });

    expect(state.isDone).toBe(false);
  });
});
