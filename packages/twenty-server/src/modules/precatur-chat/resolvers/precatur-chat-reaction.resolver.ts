import { UseGuards } from '@nestjs/common';
import { Args, Mutation } from '@nestjs/graphql';

import GraphQLJSON from 'graphql-type-json';

import { CoreResolver } from 'src/engine/api/graphql/graphql-config/decorators/core-resolver.decorator';
import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { getWorkspaceAuthContext } from 'src/engine/core-modules/auth/storage/workspace-auth-context.storage';
import { CustomPermissionGuard } from 'src/engine/guards/custom-permission.guard';
import { NoImpersonationGuard } from 'src/engine/guards/no-impersonation.guard';
import { WorkspaceAuthGuard } from 'src/engine/guards/workspace-auth.guard';
import { type PrecaturChatReactions } from 'src/modules/precatur-chat/constants/precatur-chat-reactions.constant';
import { PrecaturChatReactionService } from 'src/modules/precatur-chat/services/precatur-chat-reaction.service';

// Precatur: reagir a uma mensagem do chat por registro. O campo "reacoes" não
// é gravável pela API genérica (travas do chat); só por aqui. Personificar
// outra pessoa (recurso de administrador) não reage no nome dela.
@UseGuards(WorkspaceAuthGuard, NoImpersonationGuard, CustomPermissionGuard)
@CoreResolver()
export class PrecaturChatReactionResolver {
  constructor(
    private readonly precaturChatReactionService: PrecaturChatReactionService,
  ) {}

  // Liga/desliga a reação de quem está logado; devolve as reações da mensagem
  @Mutation(() => GraphQLJSON)
  async togglePrecaturChatReaction(
    @Args('messageId', { type: () => UUIDScalarType }) messageId: string,
    @Args('emoji', { type: () => String }) emoji: string,
  ): Promise<PrecaturChatReactions> {
    return this.precaturChatReactionService.toggleReaction({
      authContext: getWorkspaceAuthContext(),
      messageId,
      emoji,
    });
  }
}
