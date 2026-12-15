import { Injectable, Logger } from '@nestjs/common';

import { type ObjectRecordEvent } from 'twenty-shared/database-events';

import { OnDatabaseBatchEvent } from 'src/engine/api/graphql/graphql-query-runner/decorators/on-database-batch-event.decorator';
import { DatabaseEventAction } from 'src/engine/api/graphql/graphql-query-runner/enums/database-event-action';
import { type WorkspaceEventBatch } from 'src/engine/workspace-event-emitter/types/workspace-event-batch.type';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';
import {
  PRECATUR_SHARED_FIELD_PAIRS,
  PRECATUR_SHARED_FIELDS_ANALYSIS_OBJECT_NAME,
  PRECATUR_SHARED_FIELDS_DEAL_OBJECT_NAME,
} from 'src/modules/precatur-shared-fields/constants/precatur-shared-fields.constants';
import { PrecaturSharedFieldsService } from 'src/modules/precatur-shared-fields/services/precatur-shared-fields.service';
import {
  getPrecaturSharedFieldAnalysisSyncRequests,
  getPrecaturSharedFieldDealSyncRequests,
  type PrecaturSharedFieldEvent,
  type PrecaturSharedFieldEventAction,
} from 'src/modules/precatur-shared-fields/utils/get-precatur-shared-field-sync-requests.util';

type RecordBatch = WorkspaceEventBatch<
  ObjectRecordEvent<Record<string, unknown>>
>;

// Ouve o negócio e a análise. UPSERTED não é ouvido: o ORM sempre o emite junto
// com CREATED/UPDATED (rodaria duas vezes).
@Injectable()
export class PrecaturSharedFieldsListener {
  private readonly logger = new Logger(PrecaturSharedFieldsListener.name);

  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturSharedFieldsService: PrecaturSharedFieldsService,
  ) {}

  @OnDatabaseBatchEvent(
    PRECATUR_SHARED_FIELDS_DEAL_OBJECT_NAME,
    DatabaseEventAction.UPDATED,
  )
  async handleDealUpdated(payload: RecordBatch) {
    await this.sync(payload, 'deal', 'updated');
  }

  @OnDatabaseBatchEvent(
    PRECATUR_SHARED_FIELDS_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.CREATED,
  )
  async handleAnalysisCreated(payload: RecordBatch) {
    await this.sync(payload, 'analysis', 'created');
  }

  @OnDatabaseBatchEvent(
    PRECATUR_SHARED_FIELDS_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.UPDATED,
  )
  async handleAnalysisUpdated(payload: RecordBatch) {
    await this.sync(payload, 'analysis', 'updated');
  }

  @OnDatabaseBatchEvent(
    PRECATUR_SHARED_FIELDS_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.DELETED,
  )
  async handleAnalysisDeleted(payload: RecordBatch) {
    await this.sync(payload, 'analysis', 'deleted');
  }

  @OnDatabaseBatchEvent(
    PRECATUR_SHARED_FIELDS_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.RESTORED,
  )
  async handleAnalysisRestored(payload: RecordBatch) {
    await this.sync(payload, 'analysis', 'restored');
  }

  @OnDatabaseBatchEvent(
    PRECATUR_SHARED_FIELDS_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.DESTROYED,
  )
  async handleAnalysisDestroyed(payload: RecordBatch) {
    await this.sync(payload, 'analysis', 'destroyed');
  }

  private async sync(
    payload: RecordBatch,
    source: 'deal' | 'analysis',
    action: PrecaturSharedFieldEventAction,
  ) {
    try {
      // Modo migração: a carga grava em massa; o script de carga inicial
      // acerta os dois lados depois
      if (
        await this.precaturMigrationModeService.isActive(payload.workspaceId)
      ) {
        return;
      }

      // Cada tipo de evento tem um formato (criado só tem "after", destruído
      // só "before"...): lidos como opcionais
      const events: PrecaturSharedFieldEvent[] = payload.events.map(
        (event) => ({
          workspaceMemberId: event.workspaceMemberId,
          properties:
            event.properties as PrecaturSharedFieldEvent['properties'],
        }),
      );

      const getRequests =
        source === 'deal'
          ? getPrecaturSharedFieldDealSyncRequests
          : getPrecaturSharedFieldAnalysisSyncRequests;

      await this.precaturSharedFieldsService.sync(
        payload.workspaceId,
        getRequests({ action, events, pairs: PRECATUR_SHARED_FIELD_PAIRS }),
      );
    } catch (error) {
      this.logger.error(
        `Shared fields sync failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
