import { type ActivityTargetableObject } from '@/activities/types/ActivityTargetableEntity';
import { useObjectMetadataItems } from '@/object-metadata/hooks/useObjectMetadataItems';
import { type FieldMetadataItemOption } from '@/object-metadata/types/FieldMetadataItem';
import { recordStoreFamilyState } from '@/object-record/record-store/states/recordStoreFamilyState';
import { PRECATUR_DOCUMENT_FOLDER } from '@/precatur-documents/constants/PrecaturDocumentFolder';
import { getPrecaturDocumentTargets } from '@/precatur-documents/utils/getPrecaturDocumentTargets';
import { isPrecaturDocumentCaseObject } from '@/precatur-documents/utils/isPrecaturDocumentCaseObject';
import { useAtomFamilyStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue';
import { CoreObjectNameSingular } from 'twenty-shared/types';
import { capitalize, isDefined } from 'twenty-shared/utils';

export type PrecaturDocumentFolder = {
  // Onde o upload grava
  uploadTarget: ActivityTargetableObject;
  // De onde a aba lê (pasta do precatório + anexos antigos do próprio card +
  // os demais lugares que contam para a análise do caso)
  displayTargets: ActivityTargetableObject[];
  // Onde o anexo precisa estar para contar nas regras da análise, como o
  // servidor conta (null = tudo o que aparece conta)
  countedTargets: ActivityTargetableObject[] | null;
  // null = workspace sem tipo de documento (aba Arquivos padrão)
  documentTypeOptions: FieldMetadataItemOption[] | null;
  // Objeto de um caso da Precatur (só nele a aba vira lista de conferência)
  isCaseObject: boolean;
};

const getRelatedId = (record: Record<string, unknown> | null | undefined) => {
  if (!isDefined(record)) {
    return null;
  }

  const foreignKey =
    record[`${PRECATUR_DOCUMENT_FOLDER.folderRelationFieldName}Id`];

  if (typeof foreignKey === 'string') {
    return foreignKey;
  }

  const relatedRecord = record[
    PRECATUR_DOCUMENT_FOLDER.folderRelationFieldName
  ] as { id?: unknown } | null | undefined;

  return typeof relatedRecord?.id === 'string' ? relatedRecord.id : null;
};

// linkedTargets: outros lugares cujos anexos contam para o caso (análise,
// negociação e as pastas delas; ver usePrecaturDocumentRequirementContext e
// getPrecaturDocumentTargets)
export const usePrecaturDocumentFolder = (
  targetRecord: ActivityTargetableObject,
  linkedTargets: ActivityTargetableObject[] = [],
): PrecaturDocumentFolder => {
  const { objectMetadataItems } = useObjectMetadataItems();
  const record = useAtomFamilyStateValue(
    recordStoreFamilyState,
    targetRecord.id,
  ) as Record<string, unknown> | null | undefined;

  const attachmentMetadata = objectMetadataItems.find(
    (item) => item.nameSingular === CoreObjectNameSingular.Attachment,
  );
  const targetMetadata = objectMetadataItems.find(
    (item) => item.nameSingular === targetRecord.targetObjectNameSingular,
  );
  const documentTypeField = attachmentMetadata?.fields.find(
    (field) =>
      field.name === PRECATUR_DOCUMENT_FOLDER.documentTypeFieldName &&
      field.isActive,
  );

  // Nas versões novas do Twenty o anexo expõe um campo genérico "target"
  // (relação morph) em vez de um campo por objeto ("targetPrecatorio"...)
  const canAttachTo = (objectNameSingular: string) =>
    attachmentMetadata?.fields.some(
      (field) =>
        field.name === `target${capitalize(objectNameSingular)}` ||
        (field.morphRelations ?? []).some(
          (morphRelation) =>
            morphRelation.targetObjectMetadata.nameSingular ===
            objectNameSingular,
        ),
    ) ?? false;

  const documentTypeOptions = isDefined(documentTypeField)
    ? [
        ...((documentTypeField.options ?? []) as FieldMetadataItemOption[]),
      ].sort((optionA, optionB) => optionA.position - optionB.position)
    : null;

  const isCaseObject =
    isDefined(targetMetadata) && isPrecaturDocumentCaseObject(targetMetadata);

  const folderId =
    targetRecord.targetObjectNameSingular ===
    PRECATUR_DOCUMENT_FOLDER.folderObjectName
      ? null
      : getRelatedId(record);

  return {
    ...getPrecaturDocumentTargets({
      targetRecord,
      folderId,
      linkedTargets,
      canAttachTo,
    }),
    documentTypeOptions,
    isCaseObject,
  };
};
