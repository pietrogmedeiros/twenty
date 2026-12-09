import { Injectable, Logger } from '@nestjs/common';

import {
  type ObjectRecordCreateEvent,
  type ObjectRecordUpdateEvent,
} from 'twenty-shared/database-events';
import { isDefined } from 'twenty-shared/utils';

import { OnDatabaseBatchEvent } from 'src/engine/api/graphql/graphql-query-runner/decorators/on-database-batch-event.decorator';
import { DatabaseEventAction } from 'src/engine/api/graphql/graphql-query-runner/enums/database-event-action';
import { type WorkspaceEventBatch } from 'src/engine/workspace-event-emitter/types/workspace-event-batch.type';
import { PRECATUR_STAGE_ENTRY_STAGE_FIELD_BY_OBJECT } from 'src/modules/precatur-stage-entry/constants/precatur-stage-entry.constants';
import { PrecaturStageEntryService } from 'src/modules/precatur-stage-entry/services/precatur-stage-entry.service';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

type StageRecord = Record<string, unknown> & { id: string };

@Injectable()
export class PrecaturStageEntryListener {
  private readonly logger = new Logger(PrecaturStageEntryListener.name);

  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturStageEntryService: PrecaturStageEntryService,
  ) {}

  @OnDatabaseBatchEvent('*', DatabaseEventAction.CREATED)
  async handleCreatedEvent(
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<StageRecord>>,
  ) {
    // Modo migração: o script do Bitrix grava registros já na etapa final
    if (await this.precaturMigrationModeService.isActive(payload.workspaceId)) {
      return;
    }

    const stageFieldName = this.getStageFieldName(payload);

    if (!isDefined(stageFieldName)) {
      return;
    }

    await this.stamp(
      payload,
      payload.events
        .filter((event) => isDefined(event.properties.after[stageFieldName]))
        .map((event) => ({
          id: event.properties.after.id,
          actorMemberId: event.workspaceMemberId,
        })),
    );
  }

  @OnDatabaseBatchEvent('*', DatabaseEventAction.UPDATED)
  async handleUpdatedEvent(
    payload: WorkspaceEventBatch<ObjectRecordUpdateEvent<StageRecord>>,
  ) {
    // Modo migração: o script do Bitrix grava registros já na etapa final
    if (await this.precaturMigrationModeService.isActive(payload.workspaceId)) {
      return;
    }

    const stageFieldName = this.getStageFieldName(payload);

    if (!isDefined(stageFieldName)) {
      return;
    }

    await this.stamp(
      payload,
      payload.events
        .filter(
          (event) =>
            isDefined(event.properties.diff?.[stageFieldName]) &&
            event.properties.before[stageFieldName] !==
              event.properties.after[stageFieldName],
        )
        .map((event) => ({
          id: event.properties.after.id,
          actorMemberId: event.workspaceMemberId,
        })),
    );
  }

  private getStageFieldName(payload: WorkspaceEventBatch<unknown>) {
    return PRECATUR_STAGE_ENTRY_STAGE_FIELD_BY_OBJECT[
      payload.objectMetadata.nameSingular
    ];
  }

  // Um carimbo por autor: o "Entrou na etapa em" entra no histórico em nome de
  // quem mudou a etapa (junto da mudança dela), não como "Sistema"
  private async stamp(
    payload: WorkspaceEventBatch<unknown>,
    records: { id: string; actorMemberId?: string | null }[],
  ) {
    const recordIdsByActor = new Map<string | undefined, string[]>();

    for (const record of records) {
      const actorMemberId = record.actorMemberId ?? undefined;

      recordIdsByActor.set(actorMemberId, [
        ...(recordIdsByActor.get(actorMemberId) ?? []),
        record.id,
      ]);
    }

    for (const [actorMemberId, recordIds] of recordIdsByActor) {
      try {
        await this.precaturStageEntryService.stampStageEntry({
          workspaceId: payload.workspaceId,
          objectMetadata: payload.objectMetadata,
          recordIds,
          actorMemberId,
        });
      } catch (error) {
        this.logger.error(
          `Stage entry stamp failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }
}
