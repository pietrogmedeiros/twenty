import { Injectable } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { In } from 'typeorm';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { PRECATUR_CHAT_LOCKED_FIELD_NAMES } from 'src/modules/precatur-chat/constants/precatur-chat-edit-window.constant';
import { PRECATUR_CHAT_MESSAGE_OBJECT_NAME } from 'src/modules/precatur-chat/constants/precatur-chat-object-names.constant';
import {
  getPrecaturChatEditError,
  type PrecaturChatEditableMessage,
} from 'src/modules/precatur-chat/utils/get-precatur-chat-edit-error.util';

type MessageRecord = PrecaturChatEditableMessage & { id: string };

// Precatur: edição de mensagem do chat. Usuário só edita a própria mensagem,
// até 15 min depois de enviar. Chave de API e sistema (rodízio, automações,
// correção pelo admin) não passam por esta trava.
@Injectable()
export class PrecaturChatMessageEditGuardService {
  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
  ) {}

  async validateEdit({
    authContext,
    recordIds,
    data,
  }: {
    authContext: WorkspaceAuthContext;
    recordIds: string[] | null;
    data: Record<string, unknown>;
  }): Promise<void> {
    if (authContext.type !== 'user') {
      return;
    }

    const lockedFieldName = PRECATUR_CHAT_LOCKED_FIELD_NAMES.find(
      (fieldName) => fieldName in data,
    );

    if (lockedFieldName !== undefined) {
      throw new CommonQueryRunnerException(
        `Chat message field ${lockedFieldName} cannot be edited`,
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Só o texto da mensagem pode ser editado.`,
        },
      );
    }

    if (recordIds === null || recordIds.length === 0) {
      throw new CommonQueryRunnerException(
        'Chat message edit requires explicit record ids',
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Edite uma mensagem por vez.`,
        },
      );
    }

    const workspaceId = authContext.workspace.id;

    const messages =
      await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        async () => {
          const repository =
            await this.globalWorkspaceOrmManager.getRepository<MessageRecord>(
              workspaceId,
              PRECATUR_CHAT_MESSAGE_OBJECT_NAME,
              { shouldBypassPermissionChecks: true },
            );

          return repository.find({ where: { id: In(recordIds) } });
        },
        buildSystemAuthContext(workspaceId),
      );

    const now = Date.now();

    for (const message of messages) {
      const error = getPrecaturChatEditError({
        message,
        workspaceMemberId: authContext.workspaceMemberId,
        now,
      });

      if (error === 'NOT_AUTHOR') {
        throw new CommonQueryRunnerException(
          `Chat message ${message.id} can only be edited by its author`,
          CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
          {
            userFriendlyMessage: msg`Só quem escreveu a mensagem pode editá-la.`,
          },
        );
      }

      if (error === 'WINDOW_EXPIRED') {
        throw new CommonQueryRunnerException(
          `Chat message ${message.id} edit window expired`,
          CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
          {
            userFriendlyMessage: msg`A mensagem só pode ser editada até 15 minutos depois de enviada.`,
          },
        );
      }
    }
  }
}
