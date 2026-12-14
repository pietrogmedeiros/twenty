import { Injectable, Logger } from '@nestjs/common';

import { type ObjectRecordEvent } from 'twenty-shared/database-events';

import { OnDatabaseBatchEvent } from 'src/engine/api/graphql/graphql-query-runner/decorators/on-database-batch-event.decorator';
import { DatabaseEventAction } from 'src/engine/api/graphql/graphql-query-runner/enums/database-event-action';
import { type WorkspaceEventBatch } from 'src/engine/workspace-event-emitter/types/workspace-event-batch.type';
import { PRECATUR_DEAL_SUMMARY_ANALYSIS_OBJECT_NAME } from 'src/modules/precatur-deal-summary/constants/precatur-deal-summary.constants';
import { PrecaturDealSummaryService } from 'src/modules/precatur-deal-summary/services/precatur-deal-summary.service';
import { getPrecaturDealSummaryAffectedDealIds } from 'src/modules/precatur-deal-summary/utils/get-precatur-deal-summary-affected-deal-ids.util';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

type AnalysisBatch = WorkspaceEventBatch<
  ObjectRecordEvent<Record<string, unknown>>
>;

// Análise criada, alterada, ligada a outro negócio, apagada, restaurada ou
// destruída → o resumo do(s) negócio(s) é recalculado. UPSERTED não é ouvido:
// o ORM sempre o emite junto com CREATED/UPDATED (rodaria duas vezes).
@Injectable()
export class PrecaturDealSummaryListener {
  private readonly logger = new Logger(PrecaturDealSummaryListener.name);

  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturDealSummaryService: PrecaturDealSummaryService,
  ) {}

  @OnDatabaseBatchEvent(
    PRECATUR_DEAL_SUMMARY_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.CREATED,
  )
  async handleCreated(payload: AnalysisBatch) {
    await this.sync(payload);
  }

  @OnDatabaseBatchEvent(
    PRECATUR_DEAL_SUMMARY_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.UPDATED,
  )
  async handleUpdated(payload: AnalysisBatch) {
    await this.sync(payload);
  }

  @OnDatabaseBatchEvent(
    PRECATUR_DEAL_SUMMARY_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.DELETED,
  )
  async handleDeleted(payload: AnalysisBatch) {
    await this.sync(payload, { ignoreDiff: true });
  }

  @OnDatabaseBatchEvent(
    PRECATUR_DEAL_SUMMARY_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.RESTORED,
  )
  async handleRestored(payload: AnalysisBatch) {
    await this.sync(payload, { ignoreDiff: true });
  }

  @OnDatabaseBatchEvent(
    PRECATUR_DEAL_SUMMARY_ANALYSIS_OBJECT_NAME,
    DatabaseEventAction.DESTROYED,
  )
  async handleDestroyed(payload: AnalysisBatch) {
    await this.sync(payload, { ignoreDiff: true });
  }

  private async sync(
    payload: AnalysisBatch,
    { ignoreDiff = false }: { ignoreDiff?: boolean } = {},
  ) {
    try {
      // Modo migração: a carga do Bitrix grava em massa; o script de carga
      // inicial do resumo preenche os negócios depois
      if (
        await this.precaturMigrationModeService.isActive(payload.workspaceId)
      ) {
        return;
      }

      const actorByDealId = getPrecaturDealSummaryAffectedDealIds(
        payload.events.map((event) => {
          // Cada tipo de evento tem um formato (criado só tem "after",
          // destruído só "before"...): lidos como opcionais
          const properties = event.properties as {
            before?: Record<string, unknown>;
            after?: Record<string, unknown>;
            diff?: Record<string, unknown>;
          };

          return {
            workspaceMemberId: event.workspaceMemberId,
            properties: {
              before: properties.before,
              after: properties.after,
              // Apagar/restaurar sempre mexe no resumo (a análise "mais
              // recente" pode mudar), mesmo que o diff não cite os campos
              diff: ignoreDiff ? undefined : properties.diff,
            },
          };
        }),
      );

      if (actorByDealId.size === 0) {
        return;
      }

      await this.precaturDealSummaryService.syncDeals(
        payload.workspaceId,
        actorByDealId,
      );
    } catch (error) {
      this.logger.error(
        `Deal summary sync failed: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
