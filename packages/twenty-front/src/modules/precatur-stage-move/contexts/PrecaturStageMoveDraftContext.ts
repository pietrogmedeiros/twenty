import { type FieldDefinition } from '@/object-record/record-field/ui/types/FieldDefinition';
import { type FieldMetadata } from '@/object-record/record-field/ui/types/FieldMetadata';
import { createContext } from 'react';

// Precatur: o pop-up "falta preencher" da mudança de etapa edita um RASCUNHO
// do registro (cópia no record store com id próprio). Os editores de campo do
// Twenty gravam direto no servidor; dentro do pop-up, usePersistField e o
// useUpdateRecord do FieldContext mandam a edição para cá. Nada vai ao
// servidor até "Salvar e mover".
export type PrecaturStageMoveDraftContextValue = {
  isDraftRecordId: (recordId: string) => boolean;
  persistDraftField: (args: {
    recordId: string;
    fieldDefinition: FieldDefinition<FieldMetadata>;
    valueToPersist: unknown;
  }) => void;
  setDraftInput: (recordId: string, input: Record<string, unknown>) => void;
};

export const PrecaturStageMoveDraftContext =
  createContext<PrecaturStageMoveDraftContextValue | null>(null);
