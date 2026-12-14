import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { WorkspaceActivationStatus } from 'twenty-shared/workspace';
import { Repository } from 'typeorm';

import { SentryCronMonitor } from 'src/engine/core-modules/cron/sentry-cron-monitor.decorator';
import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';
import { PRECATUR_NOTIFICATION_TASK_CRON_PATTERN } from 'src/modules/precatur-notifications/constants/precatur-notification.constants';
import { PrecaturNotificationService } from 'src/modules/precatur-notifications/services/precatur-notification.service';

// Precatur: avisa no sino a tarefa que vence em breve ou acabou de vencer
@Processor(MessageQueue.cronQueue)
export class PrecaturNotificationTaskDueCronJob {
  private readonly logger = new Logger(PrecaturNotificationTaskDueCronJob.name);

  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    @InjectRepository(WorkspaceEntity)
    private readonly workspaceRepository: Repository<WorkspaceEntity>,
    private readonly precaturNotificationService: PrecaturNotificationService,
  ) {}

  @Process(PrecaturNotificationTaskDueCronJob.name)
  @SentryCronMonitor(
    PrecaturNotificationTaskDueCronJob.name,
    PRECATUR_NOTIFICATION_TASK_CRON_PATTERN,
  )
  async handle(): Promise<void> {
    const activeWorkspaces = await this.workspaceRepository.find({
      where: { activationStatus: WorkspaceActivationStatus.ACTIVE },
      select: ['id'],
    });

    for (const workspace of activeWorkspaces) {
      if (await this.precaturMigrationModeService.isActive(workspace.id)) {
        continue;
      }

      try {
        const now = new Date();

        await this.precaturNotificationService.notifyTaskDue(workspace.id, now);
        await this.precaturNotificationService.deleteOld(workspace.id, now);
      } catch (error) {
        this.logger.debug(
          `Skipping task due notifications for workspace ${workspace.id}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }
}
