import { Module } from '@nestjs/common';

import { ThrottlerModule } from 'src/engine/core-modules/throttler/throttler.module';
import { WorkspaceManyOrAllFlatEntityMapsCacheModule } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.module';
import { PRECATUR_PRIVATE_TARGET_PRE_QUERY_HOOKS } from 'src/modules/precatur-private-objects/query-hooks/precatur-private-target.pre-query-hooks';
import { PRECATUR_DIRECT_CHAT_PRE_QUERY_HOOKS } from 'src/modules/precatur-direct-chat/query-hooks/precatur-direct-chat.pre-query-hooks';
import { PrecaturDirectChatResolver } from 'src/modules/precatur-direct-chat/resolvers/precatur-direct-chat.resolver';
import { PrecaturDirectChatService } from 'src/modules/precatur-direct-chat/services/precatur-direct-chat.service';

// Precatur: conversa direta. As consultas entram no esquema GraphQL "core"
// (o que a tela usa), por isso este módulo é importado pelo CoreEngineModule.
@Module({
  imports: [ThrottlerModule, WorkspaceManyOrAllFlatEntityMapsCacheModule],
  providers: [
    PrecaturDirectChatService,
    PrecaturDirectChatResolver,
    ...PRECATUR_DIRECT_CHAT_PRE_QUERY_HOOKS,
    ...PRECATUR_PRIVATE_TARGET_PRE_QUERY_HOOKS,
  ],
})
export class PrecaturDirectChatModule {}
