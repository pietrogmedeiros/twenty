import { Module } from '@nestjs/common';
import { DiscoveryModule } from '@nestjs/core';

import { WorkspaceQueryHookStorage } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/storage/workspace-query-hook.storage';
import { WorkspaceQueryHookMetadataAccessor } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/workspace-query-hook-metadata.accessor';
import { WorkspaceQueryHookExplorer } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/workspace-query-hook.explorer';
import { WorkspaceQueryHookService } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/workspace-query-hook.service';
import { BlocklistQueryHookModule } from 'src/modules/blocklist/query-hooks/blocklist-query-hook.module';
import { CalendarQueryHookModule } from 'src/modules/calendar/common/query-hooks/calendar-query-hook.module';
import { DashboardQueryHookModule } from 'src/modules/dashboard/query-hooks/dashboard-query-hook.module';
import { MessagingQueryHookModule } from 'src/modules/messaging/common/query-hooks/messaging-query-hook.module';
import { NoteQueryHookModule } from 'src/modules/note/query-hooks/note-query-hook.module';
import { PrecaturDealSummaryModule } from 'src/modules/precatur-deal-summary/precatur-deal-summary.module';
import { PrecaturHonorariosModule } from 'src/modules/precatur-honorarios/precatur-honorarios.module';
import { PrecaturJuridicoModule } from 'src/modules/precatur-juridico/precatur-juridico.module';
import { PrecaturPaymentMirrorModule } from 'src/modules/precatur-payment-mirror/precatur-payment-mirror.module';
import { PrecaturSharedFieldsModule } from 'src/modules/precatur-shared-fields/precatur-shared-fields.module';
import { PrecaturStageRulesModule } from 'src/modules/precatur-stage-rules/precatur-stage-rules.module';
import { TaskQueryHookModule } from 'src/modules/task/query-hooks/task-query-hook.module';
import { WorkspaceMemberQueryHookModule } from 'src/modules/workspace-member/query-hooks/workspace-member-query-hook.module';

@Module({
  imports: [
    MessagingQueryHookModule,
    CalendarQueryHookModule,
    DashboardQueryHookModule,
    BlocklistQueryHookModule,
    WorkspaceMemberQueryHookModule,
    NoteQueryHookModule,
    PrecaturStageRulesModule,
    PrecaturJuridicoModule,
    // Fica aqui (não no ModulesModule) para valer também no worker, onde rodam os workflows
    PrecaturHonorariosModule,
    // Resumo da Negociação: espelho da análise + trava dos campos espelhados
    PrecaturDealSummaryModule,
    // Campos de mão dupla negócio ↔ análise (Esfera, Honorários R$)
    PrecaturSharedFieldsModule,
    // Card do Pagamento ao cedente: espelho do negócio + trava dos campos espelhados
    PrecaturPaymentMirrorModule,
    TaskQueryHookModule,
    DiscoveryModule,
  ],
  providers: [
    WorkspaceQueryHookService,
    WorkspaceQueryHookExplorer,
    WorkspaceQueryHookMetadataAccessor,
    WorkspaceQueryHookStorage,
  ],
  exports: [WorkspaceQueryHookService],
})
export class WorkspaceQueryHookModule {}
