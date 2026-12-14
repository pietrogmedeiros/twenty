import { UseGuards } from '@nestjs/common';
import { Args, Int, Mutation, Query } from '@nestjs/graphql';

import { isDefined } from 'twenty-shared/utils';

import { CoreResolver } from 'src/engine/api/graphql/graphql-config/decorators/core-resolver.decorator';
import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { WorkspaceEntity } from 'src/engine/core-modules/workspace/workspace.entity';
import { AuthWorkspace } from 'src/engine/decorators/auth/auth-workspace.decorator';
import { AuthWorkspaceMemberId } from 'src/engine/decorators/auth/auth-workspace-member-id.decorator';
import { CustomPermissionGuard } from 'src/engine/guards/custom-permission.guard';
import { WorkspaceAuthGuard } from 'src/engine/guards/workspace-auth.guard';
import { PRECATUR_NOTIFICATION_LIST_LIMIT } from 'src/modules/precatur-notifications/constants/precatur-notification.constants';
import { PrecaturNotificationsDTO } from 'src/modules/precatur-notifications/dtos/precatur-notifications.dto';
import { PrecaturNotificationService } from 'src/modules/precatur-notifications/services/precatur-notification.service';

// Precatur: o sino lê por aqui, e não pelo objeto `notificacao`. Nenhum perfil
// de usuário tem leitura no objeto (criar-chat.mjs nega), então o tempo real,
// a busca e as relações aninhadas do Twenty não mostram notificação de
// ninguém. Esta consulta só devolve as de quem está logado (permissão própria,
// verificada aqui: CustomPermissionGuard).
@UseGuards(WorkspaceAuthGuard, CustomPermissionGuard)
@CoreResolver(() => PrecaturNotificationsDTO)
export class PrecaturNotificationResolver {
  constructor(
    private readonly precaturNotificationService: PrecaturNotificationService,
  ) {}

  @Query(() => PrecaturNotificationsDTO)
  async precaturNotifications(
    @AuthWorkspace() workspace: WorkspaceEntity,
    @AuthWorkspaceMemberId() workspaceMemberId: string | undefined,
  ): Promise<PrecaturNotificationsDTO> {
    // Chave de API (sem pessoa) não tem sino
    if (!isDefined(workspaceMemberId)) {
      return { enabled: false, unreadCount: 0, items: [] };
    }

    return this.precaturNotificationService.listForMember({
      workspaceId: workspace.id,
      workspaceMemberId,
      limit: PRECATUR_NOTIFICATION_LIST_LIMIT,
    });
  }

  // Marca como lidas (sem ids: todas). Só mexe nas da pessoa logada.
  @Mutation(() => Int)
  async markPrecaturNotificationsAsRead(
    @AuthWorkspace() workspace: WorkspaceEntity,
    @AuthWorkspaceMemberId() workspaceMemberId: string | undefined,
    @Args('ids', { type: () => [UUIDScalarType], nullable: true })
    ids: string[] | null,
  ): Promise<number> {
    if (!isDefined(workspaceMemberId)) {
      return 0;
    }

    return this.precaturNotificationService.markAsReadForMember({
      workspaceId: workspace.id,
      workspaceMemberId,
      ids: ids ?? null,
    });
  }
}
