import { Injectable } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { FieldMetadataType, RelationType } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { getFlatFieldsFromFlatObjectMetadata } from 'src/engine/api/graphql/workspace-schema-builder/utils/get-flat-fields-for-flat-object-metadata.util';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { findFlatEntityByIdInFlatEntityMaps } from 'src/engine/metadata-modules/flat-entity/utils/find-flat-entity-by-id-in-flat-entity-maps.util';
import { type FlatFieldMetadata } from 'src/engine/metadata-modules/flat-field-metadata/types/flat-field-metadata.type';
import { buildObjectIdByNameMaps } from 'src/engine/metadata-modules/flat-object-metadata/utils/build-object-id-by-name-maps.util';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import {
  PRECATUR_CIVIL_CERTIFICATE_IF_MARRIED_RULE_KEY,
  PRECATUR_DOCUMENT_RULE_PREFIX,
  PRECATUR_PRECATORIO_PROCESS_IF_NUMBER_RULE_KEY,
} from 'src/modules/precatur-documents/constants/precatur-documents.constants';
import { PrecaturDocumentFolderService } from 'src/modules/precatur-documents/services/precatur-document-folder.service';
import {
  getPrecaturMissingDocumentItems,
  isPrecaturDocumentRuleItem,
} from 'src/modules/precatur-documents/utils/get-precatur-missing-documents.util';
import { PRECATUR_STAGE_RULE_ADVISORY_ITEM_PREFIX } from 'src/modules/precatur-stage-rules/constants/precatur-stage-rule-advisory-item-prefix.constant';
import {
  PRECATUR_STAGE_RULE_DEAL_ITEM_PREFIX,
  PRECATUR_STAGE_RULE_DEAL_OBJECT_NAME,
  PRECATUR_STAGE_RULE_LINKED_DEAL_KEY,
} from 'src/modules/precatur-stage-rules/constants/precatur-stage-rule-deal-item.constant';
import { PRECATUR_STAGE_RULE_ENTRY_ONLY_STAGES } from 'src/modules/precatur-stage-rules/constants/precatur-stage-rule-entry-only-stages.constant';
import { PRECATUR_STAGE_RULE_OBJECT_NAME } from 'src/modules/precatur-stage-rules/constants/precatur-stage-rule-object-name.constant';
import { PRECATUR_STAGE_RULE_OUTCOME_STAGES } from 'src/modules/precatur-stage-rules/constants/precatur-stage-rule-outcome-stages.constant';
import {
  type PrecaturStageMoveCheck,
  type PrecaturStageMoveMissingItem,
} from 'src/modules/precatur-stage-rules/types/precatur-stage-move-check.type';
import { getPrecaturStageMoveMissingItemMessageLabel } from 'src/modules/precatur-stage-rules/utils/get-precatur-stage-move-missing-item-message-label.util';
import { getPrecaturStagesToValidate } from 'src/modules/precatur-stage-rules/utils/get-precatur-stages-to-validate.util';
import { isPrecaturStageRuleFieldFilled } from 'src/modules/precatur-stage-rules/utils/is-precatur-stage-rule-field-filled.util';

type StageRuleRecord = {
  objectNameSingular: string | null;
  stageFieldName: string | null;
  stageValue: string | null;
  requiredFieldNames: unknown;
  createdAt?: string;
};

type RecordValues = Record<string, unknown>;

type SelectOption = { value: string; label: string; position: number };

type DocumentTypesByRecordId = {
  documentTypeLabelByValue: Map<string, string>;
  typesByRecordId: Map<string, Set<string>>;
};

// Compostos chegam parciais no update (ex.: só amountMicros): junta com o salvo
const mergeRecordWithUpdate = (
  record: RecordValues,
  data: RecordValues,
): RecordValues => {
  const merged: RecordValues = { ...record };

  for (const [key, value] of Object.entries(data)) {
    const currentValue = record[key];

    merged[key] =
      typeof value === 'object' &&
      value !== null &&
      !Array.isArray(value) &&
      typeof currentValue === 'object' &&
      currentValue !== null &&
      !Array.isArray(currentValue)
        ? { ...currentValue, ...value }
        : value;
  }

  return merged;
};

const getFieldValue = (field: FlatFieldMetadata, record: RecordValues) => {
  const isManyToOneRelation =
    (field.type === FieldMetadataType.RELATION ||
      field.type === FieldMetadataType.MORPH_RELATION) &&
    (field.settings as { relationType?: RelationType } | null)?.relationType ===
      RelationType.MANY_TO_ONE;

  return isManyToOneRelation ? record[`${field.name}Id`] : record[field.name];
};

// Precatur: impede avançar de etapa sem os campos obrigatórios configurados
// na tela Configurações → Regras de etapa (registros do objeto regraEtapa)
@Injectable()
export class PrecaturStageRuleValidatorService {
  constructor(
    private readonly flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly precaturDocumentFolderService: PrecaturDocumentFolderService,
  ) {}

  // Criação (API, importação, coluna do Kanban) passa pelas mesmas regras,
  // como se o registro saísse do começo do funil até a etapa em que nasce.
  // Upsert sobre registro existente vale como edição dele.
  async validateCreate({
    authContext,
    objectName,
    records,
    upsert,
  }: {
    authContext: WorkspaceAuthContext;
    objectName: string;
    records: RecordValues[];
    upsert: boolean;
  }): Promise<void> {
    const existingIds = upsert
      ? await this.findExistingRecordIds({
          workspaceId: authContext.workspace.id,
          objectName,
          ids: records
            .map((record) => record.id)
            .filter((id): id is string => typeof id === 'string'),
        })
      : new Set<string>();

    for (const record of records) {
      const isExisting =
        typeof record.id === 'string' && existingIds.has(record.id);

      await this.validateStageChange({
        authContext,
        objectName,
        recordIds: isExisting ? [record.id as string] : null,
        data: record,
        isCreate: !isExisting,
      });
    }
  }

  async validateStageChange(args: {
    authContext: WorkspaceAuthContext;
    objectName: string;
    recordIds: string[] | null;
    data: RecordValues;
    isCreate?: boolean;
  }): Promise<void> {
    for (const check of await this.evaluateStageChange(args)) {
      if (check.missingItems.length === 0) {
        continue;
      }

      const stageLabel = check.stageLabel;
      const fieldLabels = check.missingItems
        .map(getPrecaturStageMoveMissingItemMessageLabel)
        .join(', ');

      throw new CommonQueryRunnerException(
        `Missing required fields for stage ${check.stageValue}: ${fieldLabels}`,
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Para mover para "${stageLabel}", falta: ${fieldLabels}.`,
        },
      );
    }
  }

  // O que falta para UM registro existente entrar na etapa, item a item, com
  // a mesma conta da validação (o pop-up da tela pede cada item). null: o
  // campo não é de etapa com regra ou a etapa não existe.
  async checkStageMove({
    authContext,
    objectName,
    recordId,
    stageFieldName,
    stageValue,
  }: {
    authContext: WorkspaceAuthContext;
    objectName: string;
    recordId: string;
    stageFieldName: string;
    stageValue: string;
  }): Promise<PrecaturStageMoveCheck | null> {
    const checks = await this.evaluateStageChange({
      authContext,
      objectName,
      recordIds: [recordId],
      data: { [stageFieldName]: stageValue },
    });

    return (
      checks.find((check) => check.stageFieldName === stageFieldName) ?? null
    );
  }

  // Para cada campo de etapa trocado em "data" que tem regra: o que falta
  // (somando os registros). Lista vazia: nada a validar.
  private async evaluateStageChange({
    authContext,
    objectName,
    recordIds,
    data,
    isCreate = false,
  }: {
    authContext: WorkspaceAuthContext;
    objectName: string;
    recordIds: string[] | null;
    data: RecordValues;
    isCreate?: boolean;
  }): Promise<PrecaturStageMoveCheck[]> {
    if (objectName === PRECATUR_STAGE_RULE_OBJECT_NAME) {
      return [];
    }

    const workspaceId = authContext.workspace.id;

    const { flatObjectMetadataMaps, flatFieldMetadataMaps } =
      await this.flatEntityMapsCacheService.getOrRecomputeManyOrAllFlatEntityMaps(
        {
          workspaceId,
          flatMapsKeys: ['flatObjectMetadataMaps', 'flatFieldMetadataMaps'],
        },
      );

    const { idByNameSingular } = buildObjectIdByNameMaps(
      flatObjectMetadataMaps,
    );

    // Workspace sem o objeto de regras: recurso não ativado, nada a validar
    if (!isDefined(idByNameSingular[PRECATUR_STAGE_RULE_OBJECT_NAME])) {
      return [];
    }

    const objectId = idByNameSingular[objectName];
    const objectMetadata = isDefined(objectId)
      ? findFlatEntityByIdInFlatEntityMaps({
          flatEntityId: objectId,
          flatEntityMaps: flatObjectMetadataMaps,
        })
      : undefined;

    if (!isDefined(objectMetadata)) {
      return [];
    }

    const objectFields = getFlatFieldsFromFlatObjectMetadata(
      objectMetadata,
      flatFieldMetadataMaps,
    );

    const dealObjectId = idByNameSingular[PRECATUR_STAGE_RULE_DEAL_OBJECT_NAME];
    const dealObjectMetadata =
      isDefined(dealObjectId) &&
      objectName !== PRECATUR_STAGE_RULE_DEAL_OBJECT_NAME
        ? findFlatEntityByIdInFlatEntityMaps({
            flatEntityId: dealObjectId,
            flatEntityMaps: flatObjectMetadataMaps,
          })
        : undefined;
    const dealFields = isDefined(dealObjectMetadata)
      ? getFlatFieldsFromFlatObjectMetadata(
          dealObjectMetadata,
          flatFieldMetadataMaps,
        )
      : [];

    const changedStageFields = objectFields.filter(
      (field) =>
        field.type === FieldMetadataType.SELECT &&
        Object.prototype.hasOwnProperty.call(data, field.name) &&
        isDefined(data[field.name]),
    );

    if (changedStageFields.length === 0) {
      return [];
    }

    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const ruleRepository =
          await this.globalWorkspaceOrmManager.getRepository<StageRuleRecord>(
            workspaceId,
            PRECATUR_STAGE_RULE_OBJECT_NAME,
            { shouldBypassPermissionChecks: true },
          );

        // Ordem fixa: com regra duplicada vale a última criada (a tela faz igual)
        const rules = await ruleRepository.find({
          where: {
            objectNameSingular: objectName,
            stageFieldName: In(changedStageFields.map((field) => field.name)),
          },
          order: { createdAt: 'ASC' },
        });

        if (rules.length === 0) {
          return [];
        }

        if (!isCreate && !isDefined(recordIds)) {
          throw new CommonQueryRunnerException(
            'Stage change with rules requires explicit record ids',
            CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
            {
              userFriendlyMessage: msg`Esta etapa tem campos obrigatórios. Selecione os registros para mudar a etapa.`,
            },
          );
        }

        const recordRepository =
          await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
            workspaceId,
            objectName,
            { shouldBypassPermissionChecks: true },
          );

        const storedRecords = isCreate
          ? [{ id: data.id }]
          : await recordRepository.find({
              where: { id: In(recordIds ?? []) },
            });
        const records = await this.withLinkedDeal({
          workspaceId,
          rules,
          data,
          hasDealFields: dealFields.length > 0,
          records: await this.withPrecatorioNumber({
            workspaceId,
            rules,
            data,
            records: await this.withDealCivilStatus({
              workspaceId,
              rules,
              records: storedRecords,
            }),
          }),
        });

        const documentTypesByRecordId = await this.getDocumentTypesByRecordId({
          workspaceId,
          objectName,
          rules,
          records: records.map((record) => mergeRecordWithUpdate(record, data)),
          isCreate,
        });

        return changedStageFields.flatMap((stageField) => {
          const check = this.collectMissingItemsForStageField({
            isCreate,
            documentTypesByRecordId,
            stageField,
            rules: rules.filter(
              (rule) => rule.stageFieldName === stageField.name,
            ),
            records,
            data,
            objectFields,
            dealFields,
          });

          return isDefined(check) ? [check] : [];
        });
      },
      authContext,
    );
  }

  private async findExistingRecordIds({
    workspaceId,
    objectName,
    ids,
  }: {
    workspaceId: string;
    objectName: string;
    ids: string[];
  }): Promise<Set<string>> {
    if (ids.length === 0) {
      return new Set();
    }

    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const repository =
          await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
            workspaceId,
            objectName,
            { shouldBypassPermissionChecks: true },
          );
        const existing = await repository.find({
          where: { id: In(ids) },
          withDeleted: true,
        });

        return new Set(existing.map((record) => String(record.id)));
      },
      buildSystemAuthContext(workspaceId),
    );
  }

  // A certidão de casamento depende do estado civil, que fica na Negociação.
  // Só busca quando alguma regra exige a certidão.
  private async withDealCivilStatus({
    workspaceId,
    rules,
    records,
  }: {
    workspaceId: string;
    rules: StageRuleRecord[];
    records: RecordValues[];
  }): Promise<RecordValues[]> {
    const civilRuleItem = `${PRECATUR_DOCUMENT_RULE_PREFIX}${PRECATUR_CIVIL_CERTIFICATE_IF_MARRIED_RULE_KEY}`;
    const needsCivilStatus = rules.some(
      (rule) =>
        Array.isArray(rule.requiredFieldNames) &&
        rule.requiredFieldNames.includes(civilRuleItem),
    );

    if (!needsCivilStatus) {
      return records;
    }

    return this.precaturDocumentFolderService.withDealCivilStatus({
      workspaceId,
      records,
    });
  }

  // O processo do precatório pode depender de já haver Nº de precatório.
  // Só busca quando alguma regra usa essa condição. Precatório/Negociação
  // trocados na mesma gravação já contam
  private async withPrecatorioNumber({
    workspaceId,
    rules,
    data,
    records,
  }: {
    workspaceId: string;
    rules: StageRuleRecord[];
    data: RecordValues;
    records: RecordValues[];
  }): Promise<RecordValues[]> {
    const ruleItem = `${PRECATUR_DOCUMENT_RULE_PREFIX}${PRECATUR_PRECATORIO_PROCESS_IF_NUMBER_RULE_KEY}`;
    const needsNumber = rules.some(
      (rule) =>
        Array.isArray(rule.requiredFieldNames) &&
        rule.requiredFieldNames.includes(ruleItem),
    );

    if (!needsNumber) {
      return records;
    }

    const linkedIdsInUpdate = Object.fromEntries(
      ['precatorioId', 'negociacaoId']
        .filter((fieldName) =>
          Object.prototype.hasOwnProperty.call(data, fieldName),
        )
        .map((fieldName) => [fieldName, data[fieldName]]),
    );

    return this.precaturDocumentFolderService.withPrecatorioNumber({
      workspaceId,
      records: records.map((record) => ({
        ...record,
        ...linkedIdsInUpdate,
      })),
    });
  }

  // Itens "negociacao:<campo>": carrega a negociação ligada a cada registro
  // (a trocada na mesma gravação já conta). Só busca quando alguma regra usa.
  private async withLinkedDeal({
    workspaceId,
    rules,
    data,
    hasDealFields,
    records,
  }: {
    workspaceId: string;
    rules: StageRuleRecord[];
    data: RecordValues;
    hasDealFields: boolean;
    records: RecordValues[];
  }): Promise<RecordValues[]> {
    const usesDealItems =
      hasDealFields &&
      rules.some(
        (rule) =>
          Array.isArray(rule.requiredFieldNames) &&
          rule.requiredFieldNames.some(
            (item) =>
              typeof item === 'string' &&
              item.startsWith(PRECATUR_STAGE_RULE_DEAL_ITEM_PREFIX),
          ),
      );

    if (!usesDealItems) {
      return records;
    }

    const dealIdOf = (record: RecordValues) => {
      const dealId = Object.prototype.hasOwnProperty.call(data, 'negociacaoId')
        ? data.negociacaoId
        : record.negociacaoId;

      return typeof dealId === 'string' ? dealId : null;
    };
    const dealIds = [
      ...new Set(records.map(dealIdOf).filter(isDefined)),
    ] as string[];

    const dealRepository =
      await this.globalWorkspaceOrmManager.getRepository<RecordValues>(
        workspaceId,
        PRECATUR_STAGE_RULE_DEAL_OBJECT_NAME,
        { shouldBypassPermissionChecks: true },
      );
    const deals =
      dealIds.length > 0
        ? await dealRepository.find({ where: { id: In(dealIds) } })
        : [];
    const dealById = new Map(deals.map((deal) => [String(deal.id), deal]));

    return records.map((record) => {
      const dealId = dealIdOf(record);

      return {
        ...record,
        [PRECATUR_STAGE_RULE_LINKED_DEAL_KEY]: isDefined(dealId)
          ? (dealById.get(dealId) ?? null)
          : null,
      };
    });
  }

  // Só consulta a pasta quando alguma regra exige documento
  private async getDocumentTypesByRecordId({
    workspaceId,
    objectName,
    rules,
    records,
    isCreate,
  }: {
    workspaceId: string;
    objectName: string;
    rules: StageRuleRecord[];
    records: RecordValues[];
    isCreate: boolean;
  }): Promise<DocumentTypesByRecordId | null> {
    const hasDocumentRule = rules.some(
      (rule) =>
        Array.isArray(rule.requiredFieldNames) &&
        rule.requiredFieldNames.some(
          (item) =>
            typeof item === 'string' && isPrecaturDocumentRuleItem(item),
        ),
    );

    if (!hasDocumentRule) {
      return null;
    }

    const folderContext =
      await this.precaturDocumentFolderService.getFolderContext(
        workspaceId,
        objectName,
      );

    if (!isDefined(folderContext)) {
      return null;
    }

    // Registro novo ainda não tem nenhum arquivo na pasta
    if (isCreate) {
      return {
        documentTypeLabelByValue: folderContext.documentTypeLabelByValue,
        typesByRecordId: new Map(),
      };
    }

    return {
      documentTypeLabelByValue: folderContext.documentTypeLabelByValue,
      typesByRecordId:
        await this.precaturDocumentFolderService.getDocumentTypesForRecords({
          workspaceId,
          objectName,
          records,
          folderContext,
        }),
    };
  }

  private collectMissingItemsForStageField({
    isCreate,
    documentTypesByRecordId,
    stageField,
    rules,
    records,
    data,
    objectFields,
    dealFields,
  }: {
    isCreate: boolean;
    documentTypesByRecordId: DocumentTypesByRecordId | null;
    stageField: FlatFieldMetadata;
    rules: StageRuleRecord[];
    records: RecordValues[];
    data: RecordValues;
    objectFields: FlatFieldMetadata[];
    dealFields: FlatFieldMetadata[];
  }): PrecaturStageMoveCheck | null {
    if (rules.length === 0) {
      return null;
    }

    const options = [
      ...((stageField.options as SelectOption[] | null) ?? []),
    ].sort((optionA, optionB) => optionA.position - optionB.position);

    const targetValue = data[stageField.name];
    const targetOption = options.find((option) => option.value === targetValue);

    if (!isDefined(targetOption)) {
      return null;
    }

    const requiredFieldNamesByStage = new Map<string, string[]>(
      rules.map((rule) => [
        rule.stageValue ?? '',
        Array.isArray(rule.requiredFieldNames)
          ? rule.requiredFieldNames.filter(
              (fieldName): fieldName is string => typeof fieldName === 'string',
            )
          : [],
      ]),
    );

    // Um item por rótulo da mensagem, na ordem em que aparecem (como antes)
    const missingItems = new Map<string, PrecaturStageMoveMissingItem>();
    const advisoryItems = new Map<string, PrecaturStageMoveMissingItem>();

    const addMissing = (item: PrecaturStageMoveMissingItem) => {
      const messageLabel = getPrecaturStageMoveMissingItemMessageLabel(item);

      if (!missingItems.has(messageLabel)) {
        missingItems.set(messageLabel, item);
      }
    };

    let dealId: string | null = null;

    for (const record of records) {
      const requiredFieldNames = new Set(
        getPrecaturStagesToValidate({
          options,
          // Nascer na primeira etapa é o normal (botão "novo"); nascer mais
          // adiante cobra as regras das etapas puladas
          currentValue: isCreate
            ? options[0]?.value
            : (record[stageField.name] as string | null | undefined),
          targetValue: targetOption.value,
          outcomeStages: PRECATUR_STAGE_RULE_OUTCOME_STAGES,
          entryOnlyStages: PRECATUR_STAGE_RULE_ENTRY_ONLY_STAGES,
          isCreate,
        }).flatMap((stage) => requiredFieldNamesByStage.get(stage) ?? []),
      );

      if (requiredFieldNames.size === 0) {
        continue;
      }

      const recordAfterUpdate = mergeRecordWithUpdate(record, data);

      if (
        dealId === null &&
        typeof recordAfterUpdate.negociacaoId === 'string'
      ) {
        dealId = recordAfterUpdate.negociacaoId;
      }

      for (const fieldName of requiredFieldNames) {
        const field = objectFields.find(
          (objectField) => objectField.name === fieldName,
        );

        if (
          isDefined(field) &&
          !isPrecaturStageRuleFieldFilled(
            field.type,
            getFieldValue(field, recordAfterUpdate),
          )
        ) {
          addMissing({ kind: 'field', name: field.name, label: field.label });
        }
      }

      // Itens "negociacao:<campo>": o campo da negociação ligada. Sem
      // negociação ligada, o item conta como faltando.
      const linkedDeal = (recordAfterUpdate[
        PRECATUR_STAGE_RULE_LINKED_DEAL_KEY
      ] ?? {}) as RecordValues;

      for (const itemName of requiredFieldNames) {
        if (!itemName.startsWith(PRECATUR_STAGE_RULE_DEAL_ITEM_PREFIX)) {
          continue;
        }

        const dealField = dealFields.find(
          (field) =>
            field.name ===
            itemName.slice(PRECATUR_STAGE_RULE_DEAL_ITEM_PREFIX.length),
        );

        if (
          isDefined(dealField) &&
          !isPrecaturStageRuleFieldFilled(
            dealField.type,
            getFieldValue(dealField, linkedDeal),
          )
        ) {
          addMissing({
            kind: 'dealField',
            name: dealField.name,
            label: dealField.label,
          });
        }
      }

      // Workspace sem pasta de documentos ativada: itens "documento:" são ignorados
      if (isDefined(documentTypesByRecordId)) {
        for (const document of getPrecaturMissingDocumentItems({
          ruleItems: [...requiredFieldNames],
          record: recordAfterUpdate,
          presentDocumentTypes:
            documentTypesByRecordId.typesByRecordId.get(String(record.id)) ??
            new Set(),
          documentTypeLabelByValue:
            documentTypesByRecordId.documentTypeLabelByValue,
        })) {
          addMissing({
            kind: 'document',
            name: document.documentType,
            label: document.label,
          });
        }
      }

      // Itens "aviso:<campo>" (não travam): só para o pop-up recomendar
      for (const itemName of requiredFieldNames) {
        if (!itemName.startsWith(PRECATUR_STAGE_RULE_ADVISORY_ITEM_PREFIX)) {
          continue;
        }

        const field = objectFields.find(
          (objectField) =>
            objectField.name ===
            itemName.slice(PRECATUR_STAGE_RULE_ADVISORY_ITEM_PREFIX.length),
        );

        if (
          isDefined(field) &&
          !advisoryItems.has(field.name) &&
          !isPrecaturStageRuleFieldFilled(
            field.type,
            getFieldValue(field, recordAfterUpdate),
          )
        ) {
          advisoryItems.set(field.name, {
            kind: 'field',
            name: field.name,
            label: field.label,
          });
        }
      }
    }

    const missingFieldNames = new Set(
      [...missingItems.values()]
        .filter((item) => item.kind === 'field')
        .map((item) => item.name),
    );

    return {
      stageFieldName: stageField.name,
      stageValue: targetOption.value,
      stageLabel: targetOption.label,
      missingItems: [...missingItems.values()],
      // Campo que já trava não aparece também como recomendado
      advisoryItems: [...advisoryItems.values()].filter(
        (item) => !missingFieldNames.has(item.name),
      ),
      dealId,
    };
  }
}
