import { Injectable, Logger } from '@nestjs/common';

import {
  type ObjectRecordCreateEvent,
  type ObjectRecordUpdateEvent,
} from 'twenty-shared/database-events';

import { OnDatabaseBatchEvent } from 'src/engine/api/graphql/graphql-query-runner/decorators/on-database-batch-event.decorator';
import { DatabaseEventAction } from 'src/engine/api/graphql/graphql-query-runner/enums/database-event-action';
import { type WorkspaceEventBatch } from 'src/engine/workspace-event-emitter/types/workspace-event-batch.type';
import { PrecaturCommercialPendingService } from 'src/modules/precatur-commercial-pending/services/precatur-commercial-pending.service';
import { getPrecaturCommercialPendingChanges } from 'src/modules/precatur-commercial-pending/utils/get-precatur-commercial-pending-changes.util';
import { PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME } from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

type AnalysisRecord = Record<string, unknown> & { id: string };

@Injectable()
export class PrecaturCommercialPendingListener {
  private readonly logger = new Logger(PrecaturCommercialPendingListener.name);

  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturCommercialPendingService: PrecaturCommercialPendingService,
  ) {}

  @OnDatabaseBatchEvent(
    PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.CREATED,
  )
  async handleAnalysisCreated(
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<AnalysisRecord>>,
  ) {
    await this.run(
      payload.workspaceId,
      payload.events.map((event) => ({
        after: event.properties.after,
        workspaceMemberId: event.workspaceMemberId,
      })),
    );
  }

  @OnDatabaseBatchEvent(
    PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.UPDATED,
  )
  async handleAnalysisUpdated(
    payload: WorkspaceEventBatch<ObjectRecordUpdateEvent<AnalysisRecord>>,
  ) {
    await this.run(
      payload.workspaceId,
      payload.events.map((event) => ({
        before: event.properties.before,
        after: event.properties.after,
        workspaceMemberId: event.workspaceMemberId,
      })),
    );
  }

  private async run(
    workspaceId: string,
    events: Parameters<typeof getPrecaturCommercialPendingChanges>[0],
  ) {
    try {
      // Modo migração: registros importados não avisam ninguém
      if (await this.precaturMigrationModeService.isActive(workspaceId)) {
        return;
      }

      await this.precaturCommercialPendingService.notify(
        workspaceId,
        getPrecaturCommercialPendingChanges(events),
      );
    } catch (error) {
      this.logger.error(
        `Commercial pending failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
