import { UseGuards } from '@nestjs/common';
import { Args, Mutation, Query } from '@nestjs/graphql';

import GraphQLJSON from 'graphql-type-json';

import { msg } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { CoreResolver } from 'src/engine/api/graphql/graphql-config/decorators/core-resolver.decorator';
import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { AuthWorkspace } from 'src/engine/decorators/auth/auth-workspace.decorator';
import { AuthWorkspaceMemberId } from 'src/engine/decorators/auth/auth-workspace-member-id.decorator';
import { CustomPermissionGuard } from 'src/engine/guards/custom-permission.guard';
import { NoImpersonationGuard } from 'src/engine/guards/no-impersonation.guard';
import { WorkspaceAuthGuard } from 'src/engine/guards/workspace-auth.guard';
import { type PrecaturChatReactions } from 'src/modules/precatur-chat/constants/precatur-chat-reactions.constant';
import {
  PrecaturDirectConversationsDTO,
  PrecaturDirectMessageDTO,
  PrecaturDirectThreadDTO,
} from 'src/modules/precatur-direct-chat/dtos/precatur-direct-chat.dto';
import { PrecaturDirectChatService } from 'src/modules/precatur-direct-chat/services/precatur-direct-chat.service';

const requirePerson = (workspaceMemberId: string | undefined): string => {
  if (!isDefined(workspaceMemberId)) {
    throw new CommonQueryRunnerException(
      'Direct conversations require a logged-in person',
      CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
      { userFriendlyMessage: msg`Conversa direta exige um usuário logado.` },
    );
  }

  return workspaceMemberId;
};

// Precatur: a conversa direta só existe por aqui. Os objetos conversaDireta e
// mensagemDireta não têm acesso para nenhum perfil (criar-chat.mjs nega e os
// pre-query hooks recusam), não saem em tempo real, na busca, no histórico nem
// em webhooks. Cada consulta parte do membro logado: só os dois participantes
// enxergam a conversa (permissão própria: CustomPermissionGuard).
// Personificar outra pessoa (recurso de administrador) não abre a conversa
// direta dela
@UseGuards(WorkspaceAuthGuard, NoImpersonationGuard, CustomPermissionGuard)
@CoreResolver(() => PrecaturDirectConversationsDTO)
export class PrecaturDirectChatResolver {
  constructor(
    private readonly precaturDirectChatService: PrecaturDirectChatService,
  ) {}

  @Query(() => PrecaturDirectConversationsDTO)
  async precaturDirectConversations(
    @AuthWorkspace() workspace: WorkspaceEntity,
    @AuthWorkspaceMemberId() workspaceMemberId: string | undefined,
  ): Promise<PrecaturDirectConversationsDTO> {
    if (!isDefined(workspaceMemberId)) {
      return { enabled: false, items: [] };
    }

    return this.precaturDirectChatService.listConversations({
      workspaceId: workspace.id,
      workspaceMemberId,
    });
  }

  @Query(() => PrecaturDirectThreadDTO)
  async precaturDirectThread(
    @AuthWorkspace() workspace: WorkspaceEntity,
    @AuthWorkspaceMemberId() workspaceMemberId: string | undefined,
    @Args('otherMemberId', { type: () => UUIDScalarType })
    otherMemberId: string,
  ): Promise<PrecaturDirectThreadDTO> {
    return this.precaturDirectChatService.getThread({
      workspaceId: workspace.id,
      workspaceMemberId: requirePerson(workspaceMemberId),
      otherMemberId,
    });
  }

  @Mutation(() => PrecaturDirectMessageDTO)
  async sendPrecaturDirectMessage(
    @AuthWorkspace() workspace: WorkspaceEntity,
    @AuthWorkspaceMemberId() workspaceMemberId: string | undefined,
    @Args('otherMemberId', { type: () => UUIDScalarType })
    otherMemberId: string,
    @Args('body', { type: () => String }) body: string,
    @Args('replyToMessageId', { type: () => UUIDScalarType, nullable: true })
    replyToMessageId: string | null,
  ): Promise<PrecaturDirectMessageDTO> {
    return this.precaturDirectChatService.send({
      workspaceId: workspace.id,
      workspaceMemberId: requirePerson(workspaceMemberId),
      otherMemberId,
      body,
      replyToMessageId: replyToMessageId ?? null,
    });
  }

  @Mutation(() => Boolean)
  async markPrecaturDirectConversationAsRead(
    @AuthWorkspace() workspace: WorkspaceEntity,
    @AuthWorkspaceMemberId() workspaceMemberId: string | undefined,
    @Args('otherMemberId', { type: () => UUIDScalarType })
    otherMemberId: string,
    // Hora da última mensagem que a tela mostrou
    @Args('upTo', { type: () => Date }) upTo: Date,
  ): Promise<boolean> {
    return this.precaturDirectChatService.markAsRead({
      workspaceId: workspace.id,
      workspaceMemberId: requirePerson(workspaceMemberId),
      otherMemberId,
      upTo: new Date(upTo),
    });
  }

  // Liga/desliga a reação de quem está logado numa mensagem da conversa com
  // a outra pessoa; devolve as reações da mensagem
  @Mutation(() => GraphQLJSON)
  async togglePrecaturDirectReaction(
    @AuthWorkspace() workspace: WorkspaceEntity,
    @AuthWorkspaceMemberId() workspaceMemberId: string | undefined,
    @Args('otherMemberId', { type: () => UUIDScalarType })
    otherMemberId: string,
    @Args('messageId', { type: () => UUIDScalarType }) messageId: string,
    @Args('emoji', { type: () => String }) emoji: string,
  ): Promise<PrecaturChatReactions> {
    return this.precaturDirectChatService.toggleReaction({
      workspaceId: workspace.id,
      workspaceMemberId: requirePerson(workspaceMemberId),
      otherMemberId,
      messageId,
      emoji,
    });
  }
}
