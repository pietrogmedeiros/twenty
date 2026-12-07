import { Logger } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';

import { WorkspaceActivationStatus } from 'twenty-shared/workspace';
import { Repository } from 'typeorm';

import { SentryCronMonitor } from 'src/engine/core-modules/cron/sentry-cron-monitor.decorator';
import { Process } from 'src/engine/core-modules/message-queue/decorators/process.decorator';
import { Processor } from 'src/engine/core-modules/message-queue/decorators/processor.decorator';
import { MessageQueue } from 'src/engine/core-modules/message-queue/message-queue.constants';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { PRECATUR_FOLLOW_UP_CRON_PATTERN } from 'src/modules/precatur-follow-up/constants/precatur-follow-up.constants';
import { PrecaturFollowUpService } from 'src/modules/precatur-follow-up/services/precatur-follow-up.service';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

@Processor(MessageQueue.cronQueue)
export class PrecaturFollowUpCronJob {
  private readonly logger = new Logger(PrecaturFollowUpCronJob.name);

  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    @InjectRepository(WorkspaceEntity)
    private readonly workspaceRepository: Repository<WorkspaceEntity>,
    private readonly precaturFollowUpService: PrecaturFollowUpService,
    private readonly twentyConfigService: TwentyConfigService,
  ) {}

  @Process(PrecaturFollowUpCronJob.name)
  @SentryCronMonitor(
    PrecaturFollowUpCronJob.name,
    PRECATUR_FOLLOW_UP_CRON_PATTERN,
  )
  async handle(): Promise<void> {
    // Feature ainda não lançada: nada roda até PRECATUR_FOLLOW_UP_ENABLED=true
    if (!this.twentyConfigService.get('PRECATUR_FOLLOW_UP_ENABLED')) {
      return;
    }

    const activeWorkspaces = await this.workspaceRepository.find({
      where: { activationStatus: WorkspaceActivationStatus.ACTIVE },
      select: ['id'],
    });

    for (const workspace of activeWorkspaces) {
      // Modo migração: não cobra nem avisa enquanto o Bitrix é migrado
      if (await this.precaturMigrationModeService.isActive(workspace.id)) {
        continue;
      }

      try {
        await this.precaturFollowUpService.processDueFollowUps(workspace.id);
      } catch (error) {
        // Workspace sem o objeto negociacao (ex.: Filial Salvador) cai aqui
        this.logger.debug(
          `Skipping follow-ups for workspace ${workspace.id}: ${error instanceof Error ? error.message : String(error)}`,
        );
      }
    }
  }
}
