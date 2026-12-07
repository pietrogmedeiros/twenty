import { metadataStoreState } from '@/metadata-store/states/metadataStoreState';
import { type FlatFieldMetadataItem } from '@/metadata-store/types/FlatFieldMetadataItem';
import { PRECATUR_FOLLOW_UP_HIDDEN_FIELD_NAMES } from '@/precatur-follow-up/constants/PrecaturFollowUpHiddenFieldNames';
import { createAtomSelector } from '@/ui/utilities/state/jotai/utils/createAtomSelector';

export const fieldMetadataItemsSelector = createAtomSelector<
  FlatFieldMetadataItem[]
>({
  key: 'fieldMetadataItemsSelector',
  get: ({ get }) => {
    const storeItem = get(metadataStoreState, 'fieldMetadataItems');

    const fields = storeItem.current as FlatFieldMetadataItem[];

    // Follow-up ainda não lançado: campos tratados como desativados (somem de
    // colunas, filtros e da página do registro)
    return fields.map((field) =>
      PRECATUR_FOLLOW_UP_HIDDEN_FIELD_NAMES.includes(field.name)
        ? { ...field, isActive: false }
        : field,
    );
  },
});
