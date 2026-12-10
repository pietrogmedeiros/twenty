import { Injectable } from '@nestjs/common';

import { isNonEmptyString } from '@sniptt/guards';
import { capitalize, isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';
import { type QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';

import { getFlatFieldsFromFlatObjectMetadata } from 'src/engine/api/graphql/workspace-schema-builder/utils/get-flat-fields-for-flat-object-metadata.util';
import { WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { findFlatEntityByIdInFlatEntityMaps } from 'src/engine/metadata-modules/flat-entity/utils/find-flat-entity-by-id-in-flat-entity-maps.util';
import { buildObjectIdByNameMaps } from 'src/engine/metadata-modules/flat-object-metadata/utils/build-object-id-by-name-maps.util';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import {
  PRECATUR_CIVIL_STATUS_FIELD_NAME,
  PRECATUR_DOCUMENT_FOLDER_OBJECT_NAME,
  PRECATUR_DOCUMENT_FOLDER_RELATION_FIELD_NAME,
  PRECATUR_DOCUMENT_TYPE_FIELD_NAME,
  PRECATUR_HAS_PRECATORIO_NUMBER_KEY,
  PRECATUR_PRECATORIO_NUMBER_FIELD_NAME,
} from 'src/modules/precatur-documents/constants/precatur-documents.constants';
import { isPrecaturDocumentRuleItem } from 'src/modules/precatur-documents/utils/get-precatur-missing-documents.util';

type AttachmentRecord = Record<string, unknown> & { id: string };

type SelectOption = { value: string; label: string };

const getAttachmentTargetIdName = (objectName: string) =>
  `target${capitalize(objectName)}Id`;

const FOLDER_TARGET_ID_NAME = getAttachmentTargetIdName(
  PRECATUR_DOCUMENT_FOLDER_OBJECT_NAME,
);

const FOLDER_RELATION_ID_NAME = `${PRECATUR_DOCUMENT_FOLDER_RELATION_FIELD_NAME}Id`;

const PRECATUR_DEAL_OBJECT_NAME = 'negociacao';
const PRECATUR_ANALYSIS_OBJECT_NAME = 'analiseJuridica';

export type PrecaturDocumentFolderContext = {
  documentTypeLabelByValue: Map<string, string>;
  hasRecordTarget: boolean;
};

// Precatur: lê e organiza a pasta de documentos do processo (anexos do
// Precatório + anexos do próprio card enquanto ele não tem precatório)
@Injectable()
export class PrecaturDocumentFolderService {
  constructor(
    private readonly flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
  ) {}

  // null = recurso não ativado no workspace (sem tipoDocumento no anexo ou
  // sem pasta do precatório)
  async getFolderContext(
    workspaceId: string,
    objectName: string,
  ): Promise<PrecaturDocumentFolderContext | null> {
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
    const attachmentObjectId = idByNameSingular.attachment;

    const attachmentObject = isDefined(attachmentObjectId)
      ? findFlatEntityByIdInFlatEntityMaps({
          flatEntityId: attachmentObjectId,
          flatEntityMaps: flatObjectMetadataMaps,
        })
      : undefined;

    if (!isDefined(attachmentObject)) {
      return null;
    }

    const attachmentFields = getFlatFieldsFromFlatObjectMetadata(
      attachmentObject,
      flatFieldMetadataMaps,
    );

    const documentTypeField = attachmentFields.find(
      (field) => field.name === PRECATUR_DOCUMENT_TYPE_FIELD_NAME,
    );
    const hasFolderTarget = attachmentFields.some(
      (field) =>
        field.name ===
        `target${capitalize(PRECATUR_DOCUMENT_FOLDER_OBJECT_NAME)}`,
    );

    if (!isDefined(documentTypeField) || !hasFolderTarget) {
      return null;
    }

    return {
      documentTypeLabelByValue: new Map(
        ((documentTypeField.options as SelectOption[] | null) ?? []).map(
          (option) => [option.value, option.label],
        ),
      ),
      hasRecordTarget:
        objectName !== PRECATUR_DOCUMENT_FOLDER_OBJECT_NAME &&
        attachmentFields.some(
          (field) => field.name === `target${capitalize(objectName)}`,
        ),
    };
  }

  // Precisa rodar dentro de executeInWorkspaceContext
  async getDocumentTypesByRecordId({
    workspaceId,
    objectName,
    records,
    folderContext,
  }: {
    workspaceId: string;
    objectName: string;
    records: Record<string, unknown>[];
    folderContext: PrecaturDocumentFolderContext;
  }): Promise<Map<string, Set<string>>> {
    const folderIdByRecordId = new Map<string, string | null>(
      records.map((record) => [
        String(record.id),
        objectName === PRECATUR_DOCUMENT_FOLDER_OBJECT_NAME
          ? String(record.id)
          : ((record[FOLDER_RELATION_ID_NAME] as string | null | undefined) ??
            null),
      ]),
    );

    const folderIds = [...new Set(folderIdByRecordId.values())].filter(
      isDefined,
    );
    const recordTargetIdName = getAttachmentTargetIdName(objectName);
    const recordIds = folderContext.hasRecordTarget
      ? [...folderIdByRecordId.keys()]
      : [];

    const where = [
      ...(folderIds.length > 0
        ? [{ [FOLDER_TARGET_ID_NAME]: In(folderIds) }]
        : []),
      ...(recordIds.length > 0
        ? [{ [recordTargetIdName]: In(recordIds) }]
        : []),
    ];

    const typesByRecordId = new Map<string, Set<string>>(
      [...folderIdByRecordId.keys()].map((recordId) => [recordId, new Set()]),
    );

    if (where.length === 0) {
      return typesByRecordId;
    }

    const attachmentRepository =
      await this.globalWorkspaceOrmManager.getRepository<AttachmentRecord>(
        workspaceId,
        'attachment',
        { shouldBypassPermissionChecks: true },
      );

    const attachments = await attachmentRepository.find({ where });

    for (const [recordId, folderId] of folderIdByRecordId) {
      const types = typesByRecordId.get(recordId) ?? new Set<string>();

      for (const attachment of attachments) {
        const documentType = attachment[PRECATUR_DOCUMENT_TYPE_FIELD_NAME];
        const belongsToRecord =
          (isDefined(folderId) &&
            attachment[FOLDER_TARGET_ID_NAME] === folderId) ||
          attachment[recordTargetIdName] === recordId;

        if (belongsToRecord && typeof documentType === 'string') {
          types.add(documentType);
        }
      }
    }

    return typesByRecordId;
  }

  // Tipos de documento de cada Análise Jurídica: pasta do precatório + anexos da
  // própria análise + anexos que ficaram direto na negociação ligada a ela
  // (a aba Arquivos da negociação mostra esses anexos como parte da pasta).
  // Precisa rodar dentro de executeInWorkspaceContext
  async getDocumentTypesForAnalyses({
    workspaceId,
    analyses,
    analysisFolderContext,
  }: {
    workspaceId: string;
    analyses: (Record<string, unknown> & {
      id: string;
      negociacaoId?: string | null;
    })[];
    analysisFolderContext: PrecaturDocumentFolderContext;
  }): Promise<Map<string, Set<string>>> {
    const typesByAnalysisId = await this.getDocumentTypesByRecordId({
      workspaceId,
      objectName: PRECATUR_ANALYSIS_OBJECT_NAME,
      records: analyses,
      folderContext: analysisFolderContext,
    });

    const dealIds = [
      ...new Set(analyses.map((analysis) => analysis.negociacaoId)),
    ].filter(isDefined);
    const dealFolderContext =
      dealIds.length > 0
        ? await this.getFolderContext(workspaceId, PRECATUR_DEAL_OBJECT_NAME)
        : null;

    if (!isDefined(dealFolderContext)) {
      return typesByAnalysisId;
    }

    const dealRepository = await this.globalWorkspaceOrmManager.getRepository<
      Record<string, unknown> & { id: string }
    >(workspaceId, PRECATUR_DEAL_OBJECT_NAME, {
      shouldBypassPermissionChecks: true,
    });
    const deals = await dealRepository.find({ where: { id: In(dealIds) } });
    const typesByDealId = await this.getDocumentTypesByRecordId({
      workspaceId,
      objectName: PRECATUR_DEAL_OBJECT_NAME,
      records: deals,
      folderContext: dealFolderContext,
    });

    for (const analysis of analyses) {
      const dealTypes = isDefined(analysis.negociacaoId)
        ? typesByDealId.get(analysis.negociacaoId)
        : undefined;
      const types = typesByAnalysisId.get(analysis.id);

      for (const documentType of dealTypes ?? []) {
        types?.add(documentType);
      }
    }

    return typesByAnalysisId;
  }

  // Ponto único para "que documentos este registro já tem": a Análise conta
  // também o que está na negociação ligada (mesma regra da cobrança diária, do
  // Aceite e da aba Arquivos); os demais objetos contam pasta + próprio card.
  // Precisa rodar dentro de executeInWorkspaceContext
  async getDocumentTypesForRecords({
    workspaceId,
    objectName,
    records,
    folderContext,
  }: {
    workspaceId: string;
    objectName: string;
    records: Record<string, unknown>[];
    folderContext: PrecaturDocumentFolderContext;
  }): Promise<Map<string, Set<string>>> {
    if (objectName === PRECATUR_ANALYSIS_OBJECT_NAME) {
      return this.getDocumentTypesForAnalyses({
        workspaceId,
        analyses: records as (Record<string, unknown> & {
          id: string;
          negociacaoId?: string | null;
        })[],
        analysisFolderContext: folderContext,
      });
    }

    const typesByRecordId = await this.getDocumentTypesByRecordId({
      workspaceId,
      objectName,
      records,
      folderContext,
    });

    // Cards ligados a uma negociação (Pagamento, Pós-compra...) também contam o
    // que está na negociação e na pasta do precatório dela: a aba Arquivos
    // grava no negócio quando o card ainda não tem precatório (10/12/2026)
    if (
      objectName !== PRECATUR_DEAL_OBJECT_NAME &&
      objectName !== PRECATUR_DOCUMENT_FOLDER_OBJECT_NAME
    ) {
      await this.addLinkedDealDocumentTypes({
        workspaceId,
        records: records as (Record<string, unknown> & {
          id: string;
          negociacaoId?: string | null;
        })[],
        typesByRecordId,
      });
    }

    return typesByRecordId;
  }

  // Junta aos tipos de cada registro os da negociação ligada a ele (pasta do
  // precatório da negociação + anexos da própria negociação)
  private async addLinkedDealDocumentTypes({
    workspaceId,
    records,
    typesByRecordId,
  }: {
    workspaceId: string;
    records: (Record<string, unknown> & {
      id: string;
      negociacaoId?: string | null;
    })[];
    typesByRecordId: Map<string, Set<string>>;
  }) {
    const dealIds = [
      ...new Set(
        records
          .map((record) => record.negociacaoId)
          .filter((dealId): dealId is string => typeof dealId === 'string'),
      ),
    ];

    if (dealIds.length === 0) {
      return;
    }

    const dealFolderContext = await this.getFolderContext(
      workspaceId,
      PRECATUR_DEAL_OBJECT_NAME,
    );

    if (!isDefined(dealFolderContext)) {
      return;
    }

    const dealRepository = await this.globalWorkspaceOrmManager.getRepository<
      Record<string, unknown> & { id: string }
    >(workspaceId, PRECATUR_DEAL_OBJECT_NAME, {
      shouldBypassPermissionChecks: true,
    });
    const deals = await dealRepository.find({ where: { id: In(dealIds) } });
    const typesByDealId = await this.getDocumentTypesByRecordId({
      workspaceId,
      objectName: PRECATUR_DEAL_OBJECT_NAME,
      records: deals,
      folderContext: dealFolderContext,
    });

    for (const record of records) {
      const dealTypes = isDefined(record.negociacaoId)
        ? typesByDealId.get(record.negociacaoId)
        : undefined;

      if (!isDefined(dealTypes)) {
        continue;
      }

      const types = typesByRecordId.get(record.id) ?? new Set<string>();

      for (const documentType of dealTypes) {
        types.add(documentType);
      }
      typesByRecordId.set(record.id, types);
    }
  }

  // A certidão de casamento depende do estado civil, que fica na Negociação:
  // registros ligados a uma negociação (Análise, Pós-compra) recebem o valor
  // dela. Usado pelo validador de etapa, pela cobrança diária e pelo Aceite,
  // para os três cobrarem a mesma coisa. Precisa rodar dentro de
  // executeInWorkspaceContext
  async withDealCivilStatus<TRecord extends Record<string, unknown>>({
    workspaceId,
    records,
  }: {
    workspaceId: string;
    records: TRecord[];
  }): Promise<TRecord[]> {
    const dealIds = [
      ...new Set(
        records
          .filter(
            (record) => record[PRECATUR_CIVIL_STATUS_FIELD_NAME] === undefined,
          )
          .map((record) => record.negociacaoId)
          .filter((dealId): dealId is string => typeof dealId === 'string'),
      ),
    ];

    if (dealIds.length === 0) {
      return records;
    }

    const dealRepository = await this.globalWorkspaceOrmManager.getRepository<
      Record<string, unknown> & { id: string }
    >(workspaceId, PRECATUR_DEAL_OBJECT_NAME, {
      shouldBypassPermissionChecks: true,
    });
    const deals = await dealRepository.find({ where: { id: In(dealIds) } });
    const civilStatusByDealId = new Map(
      deals.map((deal) => [
        String(deal.id),
        deal[PRECATUR_CIVIL_STATUS_FIELD_NAME] ?? null,
      ]),
    );

    return records.map((record) =>
      record[PRECATUR_CIVIL_STATUS_FIELD_NAME] === undefined &&
      typeof record.negociacaoId === 'string'
        ? {
            ...record,
            [PRECATUR_CIVIL_STATUS_FIELD_NAME]:
              civilStatusByDealId.get(record.negociacaoId) ?? null,
          }
        : record,
    );
  }

  // Marca em cada análise se o caso já tem Nº de precatório, no Precatório
  // ligado ou na Negociação (mesmo critério da etapa Direito creditório).
  // Precisa rodar dentro de executeInWorkspaceContext
  async withPrecatorioNumber<TRecord extends Record<string, unknown>>({
    workspaceId,
    records,
  }: {
    workspaceId: string;
    records: TRecord[];
  }): Promise<TRecord[]> {
    const getIds = (fieldName: string) => [
      ...new Set(
        records
          .map((record) => record[fieldName])
          .filter((id): id is string => typeof id === 'string'),
      ),
    ];

    const findNumbers = async (objectName: string, ids: string[]) => {
      if (ids.length === 0) {
        return new Map<string, unknown>();
      }

      const repository = await this.globalWorkspaceOrmManager.getRepository<
        Record<string, unknown> & { id: string }
      >(workspaceId, objectName, { shouldBypassPermissionChecks: true });
      const found = await repository.find({ where: { id: In(ids) } });

      return new Map(
        found.map((record) => [
          String(record.id),
          record[PRECATUR_PRECATORIO_NUMBER_FIELD_NAME],
        ]),
      );
    };

    const numberByPrecatorioId = await findNumbers(
      PRECATUR_DOCUMENT_FOLDER_OBJECT_NAME,
      getIds(FOLDER_RELATION_ID_NAME),
    );
    const numberByDealId = await findNumbers(
      PRECATUR_DEAL_OBJECT_NAME,
      getIds('negociacaoId'),
    );

    const hasNumber = (value: unknown) =>
      typeof value === 'string' && isNonEmptyString(value.trim());

    return records.map((record) => ({
      ...record,
      [PRECATUR_HAS_PRECATORIO_NUMBER_KEY]:
        hasNumber(
          numberByPrecatorioId.get(String(record[FOLDER_RELATION_ID_NAME])),
        ) || hasNumber(numberByDealId.get(String(record.negociacaoId))),
    }));
  }

  // Itens "documento:..." que a regra de etapa (Configurações → Regras de
  // etapa) exige para entrar na etapa. Precisa rodar dentro de
  // executeInWorkspaceContext
  async getRequiredDocumentRuleItems({
    workspaceId,
    objectName,
    stageFieldName,
    stageValue,
  }: {
    workspaceId: string;
    objectName: string;
    stageFieldName: string;
    stageValue: string;
  }): Promise<string[]> {
    const ruleRepository = await this.globalWorkspaceOrmManager.getRepository<{
      objectNameSingular: string;
      stageFieldName: string;
      stageValue: string;
      requiredFieldNames: unknown;
      createdAt?: string;
    }>(workspaceId, 'regraEtapa', { shouldBypassPermissionChecks: true });
    // Regra duplicada: vale a última criada, como no validador de etapas e na tela
    const rules = await ruleRepository.find({
      where: { objectNameSingular: objectName, stageFieldName, stageValue },
      order: { createdAt: 'ASC' },
    });
    const rule = rules.length > 0 ? rules[rules.length - 1] : undefined;
    const items: unknown[] = Array.isArray(rule?.requiredFieldNames)
      ? rule.requiredFieldNames
      : [];

    return [
      ...new Set(
        items.filter(
          (item): item is string =>
            typeof item === 'string' && isPrecaturDocumentRuleItem(item),
        ),
      ),
    ];
  }

  // Card ganhou precatório: o que foi anexado nele vai para a pasta do processo
  async moveRecordAttachmentsToFolder({
    workspaceId,
    objectName,
    folderIdByRecordId,
  }: {
    workspaceId: string;
    objectName: string;
    folderIdByRecordId: Map<string, string>;
  }) {
    if (folderIdByRecordId.size === 0) {
      return;
    }

    const folderContext = await this.getFolderContext(workspaceId, objectName);

    if (!isDefined(folderContext) || !folderContext.hasRecordTarget) {
      return;
    }

    const recordTargetIdName = getAttachmentTargetIdName(objectName);

    await this.globalWorkspaceOrmManager.executeInWorkspaceContext(async () => {
      const attachmentRepository =
        await this.globalWorkspaceOrmManager.getRepository<AttachmentRecord>(
          workspaceId,
          'attachment',
          { shouldBypassPermissionChecks: true },
        );

      for (const [recordId, folderId] of folderIdByRecordId) {
        await attachmentRepository.update({ [recordTargetIdName]: recordId }, {
          [FOLDER_TARGET_ID_NAME]: folderId,
          [recordTargetIdName]: null,
        } as QueryDeepPartialEntity<AttachmentRecord>);
      }
    }, buildSystemAuthContext(workspaceId));
  }
}
