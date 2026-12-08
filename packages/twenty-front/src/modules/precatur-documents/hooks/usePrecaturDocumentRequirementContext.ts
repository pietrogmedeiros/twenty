import { type ActivityTargetableObject } from '@/activities/types/ActivityTargetableEntity';
import { useObjectMetadataItems } from '@/object-metadata/hooks/useObjectMetadataItems';
import { type EnrichedObjectMetadataItem } from '@/object-metadata/types/EnrichedObjectMetadataItem';
import { useFindManyRecords } from '@/object-record/hooks/useFindManyRecords';
import { useObjectPermissions } from '@/object-record/hooks/useObjectPermissions';
import { recordStoreFamilyState } from '@/object-record/record-store/states/recordStoreFamilyState';
import { type ObjectRecord } from '@/object-record/types/ObjectRecord';
import { PRECATUR_DOCUMENT_FOLDER } from '@/precatur-documents/constants/PrecaturDocumentFolder';
import { isPrecaturDocumentCaseObject } from '@/precatur-documents/utils/isPrecaturDocumentCaseObject';
import { PRECATUR_STAGE_RULE_OBJECT_NAME } from '@/precatur-stage-rules/constants/PrecaturStageRuleObjectName';
import { PRECATUR_STAGE_RULE_RECORD_GQL_FIELDS } from '@/precatur-stage-rules/constants/PrecaturStageRuleRecordGqlFields';
import { useIsPrecaturStageRulesEnabled } from '@/precatur-stage-rules/hooks/useIsPrecaturStageRulesEnabled';
import { type PrecaturStageRule } from '@/precatur-stage-rules/types/PrecaturStageRule';
import { type PrecaturStageOption } from '@/precatur-stage-rules/utils/getPrecaturNextStageOption';
import { getObjectPermissionsFromMapByObjectMetadataId } from '@/settings/roles/role-permissions/objects-permissions/utils/getObjectPermissionsFromMapByObjectMetadataId';
import { useAtomFamilyStateValue } from '@/ui/utilities/state/jotai/hooks/useAtomFamilyStateValue';
import { useMemo } from 'react';
import { type RecordGqlOperationFilter } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

const {
  analysisObjectName,
  analysisStageFieldName,
  dealObjectName,
  civilStatusFieldName,
  precatorioNumberFieldName,
  folderObjectName,
  folderRelationFieldName,
} = PRECATUR_DOCUMENT_FOLDER;

const FOLDER_ID_FIELD_NAME = `${folderRelationFieldName}Id`;
const DEAL_ID_FIELD_NAME = `${dealObjectName}Id`;

const getStringField = (
  record: Record<string, unknown> | null | undefined,
  fieldName: string,
) => {
  const value = record?.[fieldName];

  return typeof value === 'string' && value !== '' ? value : null;
};

const hasActiveField = (
  objectMetadataItem: EnrichedObjectMetadataItem | undefined,
  fieldName: string,
) =>
  objectMetadataItem?.fields.some(
    (field) => field.name === fieldName && field.isActive,
  ) ?? false;

export type PrecaturDocumentRequirementContext = ReturnType<
  typeof usePrecaturDocumentRequirementContext
>;

// Tudo o que a aba Arquivos precisa para saber o que trava a próxima etapa:
// a análise ligada ao card (é ela que tem as regras de documentos), as regras
// e o estado civil do cedente (na Negociação). Vale em qualquer card ligado:
// Negociação, Análise, Pós-compra ou o próprio Precatório.
// Também devolve onde ficam os documentos que contam para a análise, como o
// servidor conta (getDocumentTypesForAnalyses): a própria análise, a pasta do
// precatório dela, a negociação ligada e a pasta do precatório da negociação.
export const usePrecaturDocumentRequirementContext = (
  targetRecord: ActivityTargetableObject,
) => {
  const isEnabled = useIsPrecaturStageRulesEnabled();
  const { objectMetadataItems } = useObjectMetadataItems();
  const { objectPermissionsByObjectMetadataId } = useObjectPermissions();
  const recordStore = useAtomFamilyStateValue(
    recordStoreFamilyState,
    targetRecord.id,
  ) as Record<string, unknown> | null | undefined;

  const targetObjectName = targetRecord.targetObjectNameSingular;

  const findMetadata = (nameSingular: string) =>
    objectMetadataItems.find((item) => item.nameSingular === nameSingular);

  const targetMetadata = findMetadata(targetObjectName);
  const analysisMetadata = findMetadata(analysisObjectName);
  const dealMetadata = findMetadata(dealObjectName);
  const ruleMetadata = findMetadata(PRECATUR_STAGE_RULE_OBJECT_NAME);

  // Sem permissão de leitura a consulta é pulada em silêncio (lista vazia):
  // nesse caso não dá para afirmar que nada falta
  const canRead = (
    objectMetadataItem: EnrichedObjectMetadataItem | undefined,
  ) =>
    isDefined(objectMetadataItem) &&
    getObjectPermissionsFromMapByObjectMetadataId({
      objectPermissionsByObjectMetadataId,
      objectMetadataId: objectMetadataItem.id,
    }).canReadObjectRecords;

  const isCaseObject =
    isDefined(targetMetadata) && isPrecaturDocumentCaseObject(targetMetadata);

  const stageOptions = useMemo<PrecaturStageOption[]>(
    () =>
      (
        analysisMetadata?.fields.find(
          (field) => field.name === analysisStageFieldName,
        )?.options ?? []
      ).map((option) => ({
        value: option.value,
        label: option.label,
        position: option.position,
      })),
    [analysisMetadata],
  );

  const analysisFilter = useMemo<RecordGqlOperationFilter | null>(() => {
    if (targetObjectName === analysisObjectName) {
      return { id: { eq: targetRecord.id } };
    }

    if (targetObjectName === dealObjectName) {
      return { [DEAL_ID_FIELD_NAME]: { eq: targetRecord.id } };
    }

    const dealId = getStringField(recordStore, DEAL_ID_FIELD_NAME);

    if (isDefined(dealId)) {
      return { [DEAL_ID_FIELD_NAME]: { eq: dealId } };
    }

    const folderId =
      targetObjectName === folderObjectName
        ? targetRecord.id
        : getStringField(recordStore, FOLDER_ID_FIELD_NAME);

    return isDefined(folderId)
      ? { [FOLDER_ID_FIELD_NAME]: { eq: folderId } }
      : null;
  }, [targetObjectName, targetRecord.id, recordStore]);

  const canQuery = isEnabled && isCaseObject && isDefined(analysisMetadata);

  // A aba Arquivos usa este hook em todo registro. Buscar um objeto que não
  // existe no workspace quebra o widget mesmo com a consulta desligada (o
  // Twenty procura os metadados antes de olhar o skip). Ex.: Filial Salvador,
  // sem Negociação nem Análise. Nesse caso a consulta, que já fica desligada,
  // aponta para o objeto da própria página, que sempre existe.
  const queryableObjectName = (
    objectMetadataItem: EnrichedObjectMetadataItem | undefined,
    nameSingular: string,
  ) => (isDefined(objectMetadataItem) ? nameSingular : targetObjectName);

  const { records: analyses, loading: isAnalysisLoading } =
    useFindManyRecords<ObjectRecord>({
      objectNameSingular: queryableObjectName(
        analysisMetadata,
        analysisObjectName,
      ),
      filter: analysisFilter ?? undefined,
      orderBy: [{ createdAt: 'DescNullsLast' }],
      limit: 1,
      skip: !canQuery || !isDefined(analysisFilter),
    });

  const analysis = analyses[0] as Record<string, unknown> | undefined;

  const rulesFilter = useMemo<RecordGqlOperationFilter>(
    () => ({ objectNameSingular: { eq: analysisObjectName } }),
    [],
  );

  // Mesma consulta dos pontos vermelhos do painel da análise (cache comum).
  // Ordem de criação: com regra duplicada vale a última, como no servidor
  const { records: rules, loading: isRulesLoading } =
    useFindManyRecords<PrecaturStageRule>({
      objectNameSingular: queryableObjectName(
        ruleMetadata,
        PRECATUR_STAGE_RULE_OBJECT_NAME,
      ),
      filter: rulesFilter,
      orderBy: [{ createdAt: 'AscNullsFirst' }],
      recordGqlFields: PRECATUR_STAGE_RULE_RECORD_GQL_FIELDS,
      skip: !canQuery || !isDefined(ruleMetadata),
    });

  const isTargetAnalysis = targetObjectName === analysisObjectName;
  const isTargetDeal = targetObjectName === dealObjectName;

  // Na própria análise/negociação o registro já está carregado: usa o que tem
  // para não esperar a consulta
  const dealId = isTargetDeal
    ? targetRecord.id
    : isTargetAnalysis
      ? (getStringField(recordStore, DEAL_ID_FIELD_NAME) ??
        getStringField(analysis, DEAL_ID_FIELD_NAME))
      : (getStringField(analysis, DEAL_ID_FIELD_NAME) ??
        getStringField(recordStore, DEAL_ID_FIELD_NAME));

  const hasCivilStatusField = hasActiveField(
    dealMetadata,
    civilStatusFieldName,
  );
  const dealHasFolderField = hasActiveField(
    dealMetadata,
    folderRelationFieldName,
  );
  const dealHasNumberField = hasActiveField(
    dealMetadata,
    precatorioNumberFieldName,
  );

  const dealFilter = useMemo<RecordGqlOperationFilter | undefined>(
    () => (isDefined(dealId) ? { id: { eq: dealId } } : undefined),
    [dealId],
  );

  const dealRecordGqlFields = useMemo(
    () => ({
      id: true,
      ...(hasCivilStatusField ? { [civilStatusFieldName]: true } : {}),
      ...(dealHasFolderField ? { [FOLDER_ID_FIELD_NAME]: true } : {}),
      ...(dealHasNumberField ? { [precatorioNumberFieldName]: true } : {}),
    }),
    [hasCivilStatusField, dealHasFolderField, dealHasNumberField],
  );

  const needsDeal =
    isDefined(dealId) &&
    (hasCivilStatusField || dealHasFolderField || dealHasNumberField);

  const { records: deals, loading: isDealLoading } =
    useFindManyRecords<ObjectRecord>({
      objectNameSingular: queryableObjectName(dealMetadata, dealObjectName),
      filter: dealFilter,
      recordGqlFields: dealRecordGqlFields,
      limit: 1,
      skip: !canQuery || !needsDeal || !isDefined(dealMetadata),
    });

  const deal = deals[0] as Record<string, unknown> | undefined;

  const analysisId = isTargetAnalysis
    ? targetRecord.id
    : getStringField(analysis, 'id');
  const analysisFolderId = isTargetAnalysis
    ? (getStringField(recordStore, FOLDER_ID_FIELD_NAME) ??
      getStringField(analysis, FOLDER_ID_FIELD_NAME))
    : getStringField(analysis, FOLDER_ID_FIELD_NAME);
  const dealFolderId = isTargetDeal
    ? (getStringField(recordStore, FOLDER_ID_FIELD_NAME) ??
      getStringField(deal, FOLDER_ID_FIELD_NAME))
    : getStringField(deal, FOLDER_ID_FIELD_NAME);

  // Nº do precatório no Precatório da análise (o servidor olha ele e a
  // Negociação): sem número nenhum é direito creditório
  const folderMetadata = findMetadata(folderObjectName);
  const folderHasNumberField = hasActiveField(
    folderMetadata,
    precatorioNumberFieldName,
  );
  const needsFolder = isDefined(analysisFolderId) && folderHasNumberField;

  const folderFilter = useMemo<RecordGqlOperationFilter | undefined>(
    () =>
      isDefined(analysisFolderId)
        ? { id: { eq: analysisFolderId } }
        : undefined,
    [analysisFolderId],
  );

  const { records: folders, loading: isFolderLoading } =
    useFindManyRecords<ObjectRecord>({
      objectNameSingular: queryableObjectName(folderMetadata, folderObjectName),
      filter: folderFilter,
      recordGqlFields: { id: true, [precatorioNumberFieldName]: true },
      limit: 1,
      skip: !canQuery || !needsFolder || !isDefined(folderMetadata),
    });

  const isNumberKnown =
    (!needsFolder || (!isFolderLoading && canRead(folderMetadata))) &&
    (!isDefined(dealId) ||
      !dealHasNumberField ||
      (!isDealLoading && isDefined(deal)));

  const hasNumberIn = (record: Record<string, unknown> | undefined) =>
    (getStringField(record, precatorioNumberFieldName)?.trim() ?? '') !== '';

  const hasPrecatorioNumber = isNumberKnown
    ? hasNumberIn(folders[0]) || hasNumberIn(deal)
    : null;

  // Onde ficam os documentos que contam para a análise (a aba lê de todos)
  const linkedTargets = useMemo<ActivityTargetableObject[]>(() => {
    if (!canQuery) {
      return [];
    }

    const candidates: [string | null, string][] = [
      [analysisId, analysisObjectName],
      [analysisFolderId, folderObjectName],
      [dealId, dealObjectName],
      [dealFolderId, folderObjectName],
    ];

    return candidates.flatMap(([id, targetObjectNameSingular]) =>
      isDefined(id) ? [{ id, targetObjectNameSingular }] : [],
    );
  }, [canQuery, analysisId, analysisFolderId, dealId, dealFolderId]);

  // Só afirma "nada pendente" com todas as consultas respondidas
  const isReady =
    canQuery &&
    isDefined(analysis) &&
    !isAnalysisLoading &&
    canRead(ruleMetadata) &&
    !isRulesLoading &&
    (!needsDeal ||
      (canRead(dealMetadata) && !isDealLoading && isDefined(deal)));

  return {
    isReady,
    analysis: analysis ?? null,
    currentStage: getStringField(analysis, analysisStageFieldName),
    rules,
    stageFieldName: analysisStageFieldName,
    stageOptions,
    civilStatus: getStringField(deal, civilStatusFieldName),
    hasPrecatorioNumber,
    linkedTargets,
  };
};
