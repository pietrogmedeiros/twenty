import { type FieldDefinition } from '@/object-record/record-field/ui/types/FieldDefinition';
import {
  type FieldMetadata,
  type FieldRelationMetadata,
} from '@/object-record/record-field/ui/types/FieldMetadata';
import { isFieldRelationManyToOne } from '@/object-record/record-field/ui/types/guards/isFieldRelationManyToOne';
import { getForeignKeyNameFromRelationFieldName } from '@/object-record/utils/getForeignKeyNameFromRelationFieldName';

// O que a edição de um campo muda no rascunho: "input" vai ao servidor no
// "Salvar e mover" (relação muitos-para-um grava a chave "<campo>Id"), e
// "storeValues" é o que a tela mostra no rascunho
export const getPrecaturStageMoveDraftFieldChange = ({
  fieldDefinition,
  valueToPersist,
}: {
  fieldDefinition: FieldDefinition<FieldMetadata>;
  valueToPersist: unknown;
}): {
  input: Record<string, unknown>;
  storeValues: Record<string, unknown>;
} => {
  const fieldName = fieldDefinition.metadata.fieldName;

  if (
    isFieldRelationManyToOne(
      fieldDefinition as FieldDefinition<FieldRelationMetadata>,
    )
  ) {
    const relatedRecord = valueToPersist as { id?: unknown } | null | undefined;
    const relatedId =
      typeof relatedRecord?.id === 'string' ? relatedRecord.id : null;
    const foreignKeyName = getForeignKeyNameFromRelationFieldName(fieldName);

    return {
      input: { [foreignKeyName]: relatedId },
      storeValues: {
        [fieldName]: relatedId === null ? null : valueToPersist,
        [foreignKeyName]: relatedId,
      },
    };
  }

  return {
    input: { [fieldName]: valueToPersist },
    storeValues: { [fieldName]: valueToPersist },
  };
};
