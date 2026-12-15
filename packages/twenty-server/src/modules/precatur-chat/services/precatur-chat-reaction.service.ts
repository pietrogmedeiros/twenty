import { Injectable } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { isUserAuthContext } from 'src/engine/core-modules/auth/guards/is-user-auth-context.guard';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { PermissionsException } from 'src/engine/metadata-modules/permissions/permissions.exception';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { getWorkspaceContext } from 'src/engine/twenty-orm/storage/orm-workspace-context.storage';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { resolveRolePermissionConfig } from 'src/engine/twenty-orm/utils/resolve-role-permission-config.util';
import { PRECATUR_CHAT_MESSAGE_OBJECT_NAME } from 'src/modules/precatur-chat/constants/precatur-chat-object-names.constant';
import {
  PRECATUR_CHAT_REACTIONS_FIELD_NAME,
  type PrecaturChatReactions,
} from 'src/modules/precatur-chat/constants/precatur-chat-reactions.constant';
import { getPrecaturObjectFieldNames } from 'src/modules/precatur-chat/utils/get-precatur-object-field-names.util';
import { isPrecaturChatReactionEmoji } from 'src/modules/precatur-chat/utils/toggle-precatur-chat-reaction.util';
import { writePrecaturChatReactionToggle } from 'src/modules/precatur-chat/utils/write-precatur-chat-reaction-toggle.util';

const throwInvalid = (
  message: string,
  userFriendlyMessage: ReturnType<typeof msg>,
): never => {
  throw new CommonQueryRunnerException(
    message,
    CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
    { userFriendlyMessage },
  );
};

// Precatur: reações nas mensagens do chat por registro. Quem consegue LER a
// mensagem (com as permissões da própria função) pode reagir; a gravação é do
// servidor e mexe só no campo de reações.
@Injectable()
export class PrecaturChatReactionService {
  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
  ) {}

  async toggleReaction({
    authContext,
    messageId,
    emoji,
  }: {
    authContext: WorkspaceAuthContext;
    messageId: string;
    emoji: string;
  }): Promise<PrecaturChatReactions> {
    if (!isUserAuthContext(authContext)) {
      return throwInvalid(
        'Chat reactions require a logged-in person',
        msg`Reagir exige um usuário logado.`,
      );
    }

    if (!isPrecaturChatReactionEmoji(emoji)) {
      return throwInvalid(
        'Chat reaction emoji not allowed',
        msg`Esta reação não está disponível.`,
      );
    }

    const workspaceId = authContext.workspace.id;

    const fieldNames = await getPrecaturObjectFieldNames(
      this.flatEntityMapsCacheService,
      workspaceId,
      PRECATUR_CHAT_MESSAGE_OBJECT_NAME,
    );

    if (!fieldNames.has(PRECATUR_CHAT_REACTIONS_FIELD_NAME)) {
      return throwInvalid(
        'Chat reactions field not found in workspace',
        msg`As reações ainda não foram ativadas neste CRM.`,
      );
    }

    if (!(await this.canReadMessage(authContext, messageId))) {
      return this.throwNotFound();
    }

    const reactions =
      await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        () =>
          writePrecaturChatReactionToggle({
            globalWorkspaceOrmManager: this.globalWorkspaceOrmManager,
            workspaceId,
            objectNameSingular: PRECATUR_CHAT_MESSAGE_OBJECT_NAME,
            messageId,
            emoji,
            workspaceMemberId: authContext.workspaceMemberId,
          }),
        buildSystemAuthContext(workspaceId),
      );

    if (!isDefined(reactions)) {
      return this.throwNotFound();
    }

    return reactions;
  }

  // A mesma leitura que a tela faria: função da pessoa (e as regras por
  // linha, quando houver). Mensagem na lixeira não aparece.
  private async canReadMessage(
    authContext: WorkspaceAuthContext,
    messageId: string,
  ): Promise<boolean> {
    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const workspaceContext = getWorkspaceContext();
        const rolePermissionConfig = resolveRolePermissionConfig({
          authContext: workspaceContext.authContext,
          userWorkspaceRoleMap: workspaceContext.userWorkspaceRoleMap,
          apiKeyRoleMap: workspaceContext.apiKeyRoleMap,
        });

        if (!isDefined(rolePermissionConfig)) {
          return false;
        }

        const repository = await this.globalWorkspaceOrmManager.getRepository<{
          id: string;
        }>(
          authContext.workspace.id,
          PRECATUR_CHAT_MESSAGE_OBJECT_NAME,
          rolePermissionConfig,
        );

        try {
          return isDefined(
            await repository.findOne({
              where: { id: messageId },
              select: { id: true },
            }),
          );
        } catch (error) {
          if (error instanceof PermissionsException) {
            return false;
          }

          throw error;
        }
      },
      authContext,
    );
  }

  private throwNotFound(): never {
    return throwInvalid(
      'Chat message not found for reaction',
      msg`A mensagem não foi encontrada.`,
    );
  }
}
