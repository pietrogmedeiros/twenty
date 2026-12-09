import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { WorkspaceDomainsModule } from 'src/engine/core-modules/domain/workspace-domains/workspace-domains.module';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { PrecaturChatMentionNotificationJob } from 'src/modules/precatur-chat/jobs/precatur-chat-mention-notification.job';
import { PrecaturChatMessageListener } from 'src/modules/precatur-chat/listeners/precatur-chat-message.listener';
import { PrecaturChatMessageUpdateManyPreQueryHook } from 'src/modules/precatur-chat/query-hooks/precatur-chat-message.update-many.pre-query-hook';
import { PrecaturChatMessageUpdateOnePreQueryHook } from 'src/modules/precatur-chat/query-hooks/precatur-chat-message.update-one.pre-query-hook';
import { PrecaturChatMessageEditGuardService } from 'src/modules/precatur-chat/services/precatur-chat-message-edit-guard.service';
import { PrecaturChatSystemMessageService } from 'src/modules/precatur-chat/services/precatur-chat-system-message.service';
import { PrecaturMigrationModeModule } from 'src/modules/precatur-migration-mode/precatur-migration-mode.module';

// Precatur: chat interno por registro (avisos de menção e edição pelo autor)
@Module({
  imports: [
    PrecaturMigrationModeModule,
    WorkspaceDomainsModule,
    TypeOrmModule.forFeature([WorkspaceEntity]),
  ],
  providers: [
    PrecaturChatMessageListener,
    PrecaturChatMentionNotificationJob,
    PrecaturChatSystemMessageService,
    PrecaturChatMessageEditGuardService,
    PrecaturChatMessageUpdateOnePreQueryHook,
    PrecaturChatMessageUpdateManyPreQueryHook,
  ],
  exports: [PrecaturChatSystemMessageService],
})
export class PrecaturChatModule {}
