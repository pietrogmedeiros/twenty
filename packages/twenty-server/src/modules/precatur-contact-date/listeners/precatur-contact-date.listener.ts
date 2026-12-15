import { Injectable, Logger } from '@nestjs/common';

import { type ObjectRecordEvent } from 'twenty-shared/database-events';

import { OnDatabaseBatchEvent } from 'src/engine/api/graphql/graphql-query-runner/decorators/on-database-batch-event.decorator';
import { DatabaseEventAction } from 'src/engine/api/graphql/graphql-query-runner/enums/database-event-action';
import { type WorkspaceEventBatch } from 'src/engine/workspace-event-emitter/types/workspace-event-batch.type';
import { PRECATUR_CONTACT_DATE_OBJECT_NAME } from 'src/modules/precatur-contact-date/constants/precatur-contact-date.constants';
import { PrecaturContactDateService } from 'src/modules/precatur-contact-date/services/precatur-contact-date.service';
import {
  getPrecaturContactDateChanges,
  type PrecaturContactDateChange,
} from 'src/modules/precatur-contact-date/utils/get-precatur-contact-date-changes.util';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

type DealBatch = WorkspaceEventBatch<
  ObjectRecordEvent<Record<string, unknown>>
>;

@Injectable()
export class PrecaturContactDateListener {
  private readonly logger = new Logger(PrecaturContactDateListener.name);

  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturContactDateService: PrecaturContactDateService,
  ) {}

  @OnDatabaseBatchEvent(
    PRECATUR_CONTACT_DATE_OBJECT_NAME,
    DatabaseEventAction.CREATED,
  )
  async handleCreatedEvent(payload: DealBatch) {
    await this.sync(payload);
  }

  @OnDatabaseBatchEvent(
    PRECATUR_CONTACT_DATE_OBJECT_NAME,
    DatabaseEventAction.UPDATED,
  )
  async handleUpdatedEvent(payload: DealBatch) {
    await this.sync(payload);
  }

  // Ouve gravações do servidor (tela, API, importação). Como o "Entrou na
  // etapa em", não roda para gravações feitas no worker (workflows).
  private async sync(payload: DealBatch) {
    try {
      // Modo migração: carga em massa traz o valor do sistema antigo, sem data
      if (
        await this.precaturMigrationModeService.isActive(payload.workspaceId)
      ) {
        return;
      }
    } catch (error) {
      this.logger.error(
        `Contact date migration check failed: ${error instanceof Error ? error.message : String(error)}`,
      );

      return;
    }

    const changes = getPrecaturContactDateChanges(
      payload.events.map((event) => ({
        workspaceMemberId: event.workspaceMemberId,
        // Criado só tem "after"; editado tem before/after/diff
        properties: event.properties as {
          before?: Record<string, unknown>;
          after?: Record<string, unknown>;
          diff?: Record<string, unknown>;
        },
      })),
    );

    // Uma gravação por autor: a data entra no histórico em nome de quem
    // marcou o "Contato realizado", não como "Sistema"
    const changesByActor = new Map<
      string | undefined,
      PrecaturContactDateChange[]
    >();

    for (const change of changes) {
      changesByActor.set(change.actorMemberId, [
        ...(changesByActor.get(change.actorMemberId) ?? []),
        change,
      ]);
    }

    for (const [actorMemberId, actorChanges] of changesByActor) {
      try {
        await this.precaturContactDateService.applyChanges({
          workspaceId: payload.workspaceId,
          objectMetadata: payload.objectMetadata,
          changes: actorChanges,
          actorMemberId,
        });
      } catch (error) {
        this.logger.error(
          `Contact date sync failed: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }
}
