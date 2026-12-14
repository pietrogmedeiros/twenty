import { Module } from '@nestjs/common';

import { PRECATUR_DIRECT_CHAT_PRE_QUERY_HOOKS } from 'src/modules/precatur-direct-chat/query-hooks/precatur-direct-chat.pre-query-hooks';
import { PrecaturDirectChatResolver } from 'src/modules/precatur-direct-chat/resolvers/precatur-direct-chat.resolver';
import { PrecaturDirectChatService } from 'src/modules/precatur-direct-chat/services/precatur-direct-chat.service';

// Precatur: conversa direta. As consultas entram no esquema GraphQL "core"
// (o que a tela usa), por isso este módulo é importado pelo CoreEngineModule.
@Module({
  providers: [
    PrecaturDirectChatService,
    PrecaturDirectChatResolver,
    ...PRECATUR_DIRECT_CHAT_PRE_QUERY_HOOKS,
  ],
})
export class PrecaturDirectChatModule {}
