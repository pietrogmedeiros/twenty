import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';

import { WorkspaceDomainsModule } from 'src/engine/core-modules/domain/workspace-domains/workspace-domains.module';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { WorkspaceManyOrAllFlatEntityMapsCacheModule } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.module';
import { PrecaturChatMentionNotificationJob } from 'src/modules/precatur-chat/jobs/precatur-chat-mention-notification.job';
import { PrecaturChatMessageListener } from 'src/modules/precatur-chat/listeners/precatur-chat-message.listener';
import { PrecaturChatMessageCreateManyPreQueryHook } from 'src/modules/precatur-chat/query-hooks/precatur-chat-message.create-many.pre-query-hook';
import { PrecaturChatMessageCreateOnePreQueryHook } from 'src/modules/precatur-chat/query-hooks/precatur-chat-message.create-one.pre-query-hook';
import { PrecaturChatMessageDeleteManyPreQueryHook } from 'src/modules/precatur-chat/query-hooks/precatur-chat-message.delete-many.pre-query-hook';
import { PrecaturChatMessageDeleteOnePreQueryHook } from 'src/modules/precatur-chat/query-hooks/precatur-chat-message.delete-one.pre-query-hook';
import { PrecaturChatMessageDestroyManyPreQueryHook } from 'src/modules/precatur-chat/query-hooks/precatur-chat-message.destroy-many.pre-query-hook';
import { PrecaturChatMessageDestroyOnePreQueryHook } from 'src/modules/precatur-chat/query-hooks/precatur-chat-message.destroy-one.pre-query-hook';
import { PrecaturChatMessageRestoreManyPreQueryHook } from 'src/modules/precatur-chat/query-hooks/precatur-chat-message.restore-many.pre-query-hook';
import { PrecaturChatMessageRestoreOnePreQueryHook } from 'src/modules/precatur-chat/query-hooks/precatur-chat-message.restore-one.pre-query-hook';
import { PrecaturChatMessageUpdateManyPreQueryHook } from 'src/modules/precatur-chat/query-hooks/precatur-chat-message.update-many.pre-query-hook';
import { PrecaturChatMessageUpdateOnePreQueryHook } from 'src/modules/precatur-chat/query-hooks/precatur-chat-message.update-one.pre-query-hook';
import { PrecaturChatMessageEditGuardService } from 'src/modules/precatur-chat/services/precatur-chat-message-edit-guard.service';
import { PrecaturChatSystemMessageService } from 'src/modules/precatur-chat/services/precatur-chat-system-message.service';
import { PrecaturMigrationModeModule } from 'src/modules/precatur-migration-mode/precatur-migration-mode.module';

// Precatur: chat interno por registro (avisos de menção; edição, exclusão e
// restauração só pelo autor)
@Module({
  imports: [
    PrecaturMigrationModeModule,
    WorkspaceDomainsModule,
    WorkspaceManyOrAllFlatEntityMapsCacheModule,
    TypeOrmModule.forFeature([WorkspaceEntity]),
  ],
  providers: [
    PrecaturChatMessageListener,
    PrecaturChatMentionNotificationJob,
    PrecaturChatSystemMessageService,
    PrecaturChatMessageEditGuardService,
    PrecaturChatMessageCreateOnePreQueryHook,
    PrecaturChatMessageCreateManyPreQueryHook,
    PrecaturChatMessageUpdateOnePreQueryHook,
    PrecaturChatMessageUpdateManyPreQueryHook,
    PrecaturChatMessageDeleteOnePreQueryHook,
    PrecaturChatMessageDeleteManyPreQueryHook,
    PrecaturChatMessageRestoreOnePreQueryHook,
    PrecaturChatMessageRestoreManyPreQueryHook,
    PrecaturChatMessageDestroyOnePreQueryHook,
    PrecaturChatMessageDestroyManyPreQueryHook,
  ],
  exports: [PrecaturChatSystemMessageService],
})
export class PrecaturChatModule {}
