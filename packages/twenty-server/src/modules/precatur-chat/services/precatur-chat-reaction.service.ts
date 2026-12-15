import { Injectable, Logger } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { DatabaseEventAction } from 'src/engine/api/graphql/graphql-query-runner/enums/database-event-action';
import { isUserAuthContext } from 'src/engine/core-modules/auth/guards/is-user-auth-context.guard';
import { type RawAuthContext } from 'src/engine/core-modules/auth/types/raw-auth-context.type';
import {
  type UserWorkspaceAuthContext,
  type WorkspaceAuthContext,
} from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { ThrottlerService } from 'src/engine/core-modules/throttler/throttler.service';
import { WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { PermissionsException } from 'src/engine/metadata-modules/permissions/permissions.exception';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { getWorkspaceContext } from 'src/engine/twenty-orm/storage/orm-workspace-context.storage';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { formatTwentyOrmEventToDatabaseBatchEvent } from 'src/engine/twenty-orm/utils/format-twenty-orm-event-to-database-batch-event.util';
import { resolveRolePermissionConfig } from 'src/engine/twenty-orm/utils/resolve-role-permission-config.util';
import { PRECATUR_CHAT_MESSAGE_OBJECT_NAME } from 'src/modules/precatur-chat/constants/precatur-chat-object-names.constant';
import {
  PRECATUR_CHAT_REACTION_LIMIT,
  PRECATUR_CHAT_REACTION_WINDOW_IN_MS,
  PRECATUR_CHAT_REACTIONS_FIELD_NAME,
  type PrecaturChatReactions,
} from 'src/modules/precatur-chat/constants/precatur-chat-reactions.constant';
import {
  getPrecaturObjectMetadataContext,
  type PrecaturObjectMetadataContext,
} from 'src/modules/precatur-chat/utils/get-precatur-object-metadata-context.util';
import { togglePrecaturChatReactionAtomically } from 'src/modules/precatur-chat/utils/toggle-precatur-chat-reaction-atomically.util';
import {
  isPrecaturChatReactionEmoji,
  togglePrecaturChatReaction,
} from 'src/modules/precatur-chat/utils/toggle-precatur-chat-reaction.util';

type MessageRecord = { id: string } & Record<string, unknown>;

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
// servidor, numa instrução só, e mexe só no campo de reações.
@Injectable()
export class PrecaturChatReactionService {
  private readonly logger = new Logger(PrecaturChatReactionService.name);

  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
    private readonly throttlerService: ThrottlerService,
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

    const metadataContext = await getPrecaturObjectMetadataContext(
      this.flatEntityMapsCacheService,
      workspaceId,
      PRECATUR_CHAT_MESSAGE_OBJECT_NAME,
    );

    if (
      !isDefined(metadataContext) ||
      !metadataContext.fieldNames.has(PRECATUR_CHAT_REACTIONS_FIELD_NAME)
    ) {
      return throwInvalid(
        'Chat reactions field not found in workspace',
        msg`As reações ainda não foram ativadas neste CRM.`,
      );
    }

    // Limite por pessoa (ninguém enche a tela dos outros de eventos)
    await this.throttlerService.tokenBucketThrottleOrThrow(
      `precatur-chat-reaction:${workspaceId}:${authContext.workspaceMemberId.toLowerCase()}`,
      1,
      PRECATUR_CHAT_REACTION_LIMIT,
      PRECATUR_CHAT_REACTION_WINDOW_IN_MS,
    );

    if (!(await this.canReadMessage(authContext, messageId))) {
      return this.throwNotFound();
    }

    const reactions = await togglePrecaturChatReactionAtomically({
      globalWorkspaceOrmManager: this.globalWorkspaceOrmManager,
      workspaceId,
      flatObjectMetadata: metadataContext.flatObjectMetadata,
      messageId,
      emoji,
      workspaceMemberId: authContext.workspaceMemberId,
    });

    if (!isDefined(reactions)) {
      return this.throwNotFound();
    }

    // A reação já está gravada: falha no aviso de tempo real não desfaz nada
    try {
      await this.emitUpdateEvent({
        authContext,
        metadataContext,
        messageId,
        emoji,
        reactions,
      });
    } catch (error) {
      this.logger.warn(
        `Reação gravada sem aviso de tempo real (${error instanceof Error ? error.message : String(error)})`,
      );
    }

    return reactions;
  }

  // O SQL direto não passa pelo ORM, que é quem avisa as telas abertas: o
  // evento de atualização é emitido aqui, pelo mesmo emissor e no mesmo
  // formato do ORM (antes/depois). O "antes" é o "depois" com a reação
  // desfeita (ligar/desligar a mesma reação volta ao estado anterior).
  private async emitUpdateEvent({
    authContext,
    metadataContext,
    messageId,
    emoji,
    reactions,
  }: {
    authContext: UserWorkspaceAuthContext;
    metadataContext: PrecaturObjectMetadataContext;
    messageId: string;
    emoji: string;
    reactions: PrecaturChatReactions;
  }): Promise<void> {
    const workspaceId = authContext.workspace.id;

    await this.globalWorkspaceOrmManager.executeInWorkspaceContext(async () => {
      const repository =
        await this.globalWorkspaceOrmManager.getRepository<MessageRecord>(
          workspaceId,
          PRECATUR_CHAT_MESSAGE_OBJECT_NAME,
          { shouldBypassPermissionChecks: true },
        );
      const stored = await repository.findOne({ where: { id: messageId } });

      if (!isDefined(stored)) {
        return;
      }

      const after = {
        ...stored,
        [PRECATUR_CHAT_REACTIONS_FIELD_NAME]: reactions,
      };
      const before = {
        ...stored,
        [PRECATUR_CHAT_REACTIONS_FIELD_NAME]: togglePrecaturChatReaction(
          reactions,
          emoji,
          authContext.workspaceMemberId,
        ),
      };
      const dataSource =
        await this.globalWorkspaceOrmManager.getGlobalWorkspaceDataSource();

      dataSource.eventEmitterService.emitDatabaseBatchEvent(
        formatTwentyOrmEventToDatabaseBatchEvent({
          action: DatabaseEventAction.UPDATED,
          objectMetadataItem: metadataContext.flatObjectMetadata,
          flatFieldMetadataMaps: metadataContext.flatFieldMetadataMaps,
          workspaceId,
          recordsAfter: [after],
          recordsBefore: [before],
          authContext: authContext as RawAuthContext,
        }),
      );
    }, buildSystemAuthContext(workspaceId));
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
