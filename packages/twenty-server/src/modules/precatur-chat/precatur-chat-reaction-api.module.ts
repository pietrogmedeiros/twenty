import { Module } from '@nestjs/common';

import { ThrottlerModule } from 'src/engine/core-modules/throttler/throttler.module';
import { WorkspaceManyOrAllFlatEntityMapsCacheModule } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.module';
import { PrecaturChatReactionResolver } from 'src/modules/precatur-chat/resolvers/precatur-chat-reaction.resolver';
import { PrecaturChatReactionService } from 'src/modules/precatur-chat/services/precatur-chat-reaction.service';

// Precatur: a mutation de reação entra no esquema GraphQL "core" (o que a
// tela usa), por isso este módulo é importado pelo CoreEngineModule
@Module({
  imports: [ThrottlerModule, WorkspaceManyOrAllFlatEntityMapsCacheModule],
  providers: [PrecaturChatReactionService, PrecaturChatReactionResolver],
})
export class PrecaturChatReactionApiModule {}
