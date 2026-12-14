import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { PrecaturMigrationModeModule } from 'src/modules/precatur-migration-mode/precatur-migration-mode.module';
import { PrecaturNotificationTaskDueCronCommand } from 'src/modules/precatur-notifications/crons/commands/precatur-notification-task-due.cron.command';
import { PrecaturNotificationTaskDueCronJob } from 'src/modules/precatur-notifications/crons/jobs/precatur-notification-task-due.cron.job';
import { PrecaturNotificationListener } from 'src/modules/precatur-notifications/listeners/precatur-notification.listener';
import { PRECATUR_NOTIFICATION_PRE_QUERY_HOOKS } from 'src/modules/precatur-notifications/query-hooks/precatur-notification.pre-query-hooks';
import { PrecaturNotificationAccessGuardService } from 'src/modules/precatur-notifications/services/precatur-notification-access-guard.service';
import { PrecaturNotificationService } from 'src/modules/precatur-notifications/services/precatur-notification.service';

// Precatur: o sino (menção, resposta, tarefa, card atribuído, prazo de tarefa)
@Module({
  imports: [
    PrecaturMigrationModeModule,
    TypeOrmModule.forFeature([WorkspaceEntity]),
  ],
  providers: [
    PrecaturNotificationService,
    PrecaturNotificationAccessGuardService,
    PrecaturNotificationListener,
    PrecaturNotificationTaskDueCronJob,
    PrecaturNotificationTaskDueCronCommand,
    ...PRECATUR_NOTIFICATION_PRE_QUERY_HOOKS,
  ],
  exports: [
    PrecaturNotificationService,
    PrecaturNotificationTaskDueCronCommand,
  ],
})
export class PrecaturNotificationModule {}
