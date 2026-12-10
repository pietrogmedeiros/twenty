import { Injectable, Logger } from '@nestjs/common';

import {
  type ObjectRecordCreateEvent,
  type ObjectRecordUpdateEvent,
} from 'twenty-shared/database-events';
import { isDefined } from 'twenty-shared/utils';

import { OnDatabaseBatchEvent } from 'src/engine/api/graphql/graphql-query-runner/decorators/on-database-batch-event.decorator';
import { DatabaseEventAction } from 'src/engine/api/graphql/graphql-query-runner/enums/database-event-action';
import { type WorkspaceEventBatch } from 'src/engine/workspace-event-emitter/types/workspace-event-batch.type';
import { PRECATUR_DOCUMENT_REMINDER } from 'src/modules/precatur-document-reminders/constants/precatur-document-reminder.constants';
import { PrecaturDocumentReminderService } from 'src/modules/precatur-document-reminders/services/precatur-document-reminder.service';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

type PrecaturRecord = Record<string, unknown> & { id: string };

const {
  analysisObjectName,
  dealObjectName,
  acceptanceFieldName,
  stageFieldName,
  pausedStages,
} = PRECATUR_DOCUMENT_REMINDER;

const isPausedStage = (stage: unknown) =>
  typeof stage === 'string' && pausedStages.includes(stage);

// Gatilho da cobrança: aceite do negócio virou "Sim", ou análise criada/ligada
// a um negócio que já tem o aceite
@Injectable()
export class PrecaturDocumentReminderListener {
  private readonly logger = new Logger(PrecaturDocumentReminderListener.name);

  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturDocumentReminderService: PrecaturDocumentReminderService,
  ) {}

  @OnDatabaseBatchEvent(dealObjectName, DatabaseEventAction.UPDATED)
  async handleDealUpdatedEvent(
    payload: WorkspaceEventBatch<ObjectRecordUpdateEvent<PrecaturRecord>>,
  ) {
    // Modo migração: o script do Bitrix grava registros já na etapa final
    if (await this.precaturMigrationModeService.isActive(payload.workspaceId)) {
      return;
    }

    const dealIds = payload.events
      .filter(
        (event) =>
          isDefined(event.properties.diff?.[acceptanceFieldName]) &&
          event.properties.before?.[acceptanceFieldName] !== true &&
          event.properties.after?.[acceptanceFieldName] === true,
      )
      .map((event) => event.properties.after.id);

    await this.run('deal accepted', () =>
      this.precaturDocumentReminderService.startForAcceptedDeals(
        payload.workspaceId,
        dealIds,
      ),
    );
  }

  @OnDatabaseBatchEvent(analysisObjectName, DatabaseEventAction.CREATED)
  async handleAnalysisCreatedEvent(
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<PrecaturRecord>>,
  ) {
    if (await this.precaturMigrationModeService.isActive(payload.workspaceId)) {
      return;
    }

    const analysisIds = payload.events
      .map((event) => event.properties.after)
      .filter((record) => isDefined(record.negociacaoId))
      .map((record) => record.id);

    await this.run('analysis created', () =>
      this.precaturDocumentReminderService.startIfDealAccepted(
        payload.workspaceId,
        analysisIds,
      ),
    );
  }

  @OnDatabaseBatchEvent(analysisObjectName, DatabaseEventAction.UPDATED)
  async handleAnalysisUpdatedEvent(
    payload: WorkspaceEventBatch<ObjectRecordUpdateEvent<PrecaturRecord>>,
  ) {
    if (await this.precaturMigrationModeService.isActive(payload.workspaceId)) {
      return;
    }

    // Ligada a um negócio, ou saiu de "Perdido no comercial" (negócio
    // recuperado): religa se o negócio tem o aceite
    const analysisIds = payload.events
      .filter((event) => {
        const { before, after, diff } = event.properties;

        if (!isDefined(after?.negociacaoId)) {
          return false;
        }

        const isLinkedToDeal = isDefined(diff?.negociacaoId);
        const isRecovered =
          isDefined(diff?.[stageFieldName]) &&
          isPausedStage(before?.[stageFieldName]) &&
          !isPausedStage(after?.[stageFieldName]);

        return isLinkedToDeal || isRecovered;
      })
      .map((event) => event.properties.after.id);

    await this.run('analysis linked to deal or recovered', () =>
      this.precaturDocumentReminderService.startIfDealAccepted(
        payload.workspaceId,
        analysisIds,
      ),
    );
  }

  private async run(reason: string, callback: () => Promise<void>) {
    try {
      await callback();
    } catch (error) {
      // Workspace sem os campos da cobrança (script não rodado) cai aqui
      this.logger.debug(
        `Document reminder not started (${reason}): ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
