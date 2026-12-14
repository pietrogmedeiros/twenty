import { Command, CommandRunner } from 'nest-commander';

import { InjectMessageQueue } from 'src/engine/core-modules/message-queue/decorators/message-queue.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { MessageQueueService } from 'src/engine/core-modules/message-queue/services/message-queue.service';
import { PRECATUR_NOTIFICATION_TASK_CRON_PATTERN } from 'src/modules/precatur-notifications/constants/precatur-notification.constants';
import { PrecaturNotificationTaskDueCronJob } from 'src/modules/precatur-notifications/crons/jobs/precatur-notification-task-due.cron.job';

@Command({
  name: 'cron:precatur:notification-task-due',
  description:
    'Starts the Precatur bell cron for tasks due soon or just overdue',
})
export class PrecaturNotificationTaskDueCronCommand extends CommandRunner {
  constructor(
    @InjectMessageQueue(MessageQueue.cronQueue)
    private readonly messageQueueService: MessageQueueService,
  ) {
    super();
  }

  async run(): Promise<void> {
    await this.messageQueueService.addCron<undefined>({
      jobName: PrecaturNotificationTaskDueCronJob.name,
      data: undefined,
      options: {
        repeat: { pattern: PRECATUR_NOTIFICATION_TASK_CRON_PATTERN },
      },
    });
  }
}
