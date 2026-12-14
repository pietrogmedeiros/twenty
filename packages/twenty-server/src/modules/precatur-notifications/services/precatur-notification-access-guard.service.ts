import { Injectable } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { isUserAuthContext } from 'src/engine/core-modules/auth/guards/is-user-auth-context.guard';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import {
  PRECATUR_NOTIFICATION_OBJECT_NAME,
  PRECATUR_NOTIFICATION_READ_AT_FIELD_NAME,
  PRECATUR_NOTIFICATION_RECIPIENT_FIELD_NAME,
} from 'src/modules/precatur-notifications/constants/precatur-notification.constants';

type FilterPayload = { filter?: Record<string, unknown> };

// Só o servidor (sistema) e as integrações (chave de API) mexem livremente
const isUnrestricted = (authContext: WorkspaceAuthContext) =>
  authContext.type === 'system' || authContext.type === 'apiKey';

// Pela tela só se marca como lida; "atualizado por/em" o próprio Twenty
// acrescenta em toda alteração
const PRECATUR_NOTIFICATION_USER_EDITABLE_FIELD_NAMES = [
  PRECATUR_NOTIFICATION_READ_AT_FIELD_NAME,
  'updatedBy',
  'updatedAt',
];

// Precatur: travas do sino para pessoas (usuário logado), em código próprio
// (pre-query hooks), sem a permissão por linha do Twenty. Cada pessoa só lê,
// marca como lida e apaga as próprias notificações; ninguém cria pela tela ou
// pela API com login (só o servidor). Chave de API e sistema não passam aqui.
@Injectable()
export class PrecaturNotificationAccessGuardService {
  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
  ) {}

  // Leitura e alteração em lote: a consulta ganha "só as minhas"
  restrictToRecipient(
    authContext: WorkspaceAuthContext,
    payload: FilterPayload,
  ): void {
    const memberId = this.getPersonMemberId(authContext);

    if (!isDefined(memberId)) {
      return;
    }

    const ownFilter = {
      [PRECATUR_NOTIFICATION_RECIPIENT_FIELD_NAME]: { eq: memberId },
    };
    const currentFilter = payload.filter;

    // O Twenty junta o retorno do hook no payload: altera no próprio objeto
    payload.filter =
      isDefined(currentFilter) && Object.keys(currentFilter).length > 0
        ? { and: [currentFilter, ownFilter] }
        : ownFilter;
  }

  refuseCreate(authContext: WorkspaceAuthContext): void {
    if (isUnrestricted(authContext)) {
      return;
    }

    throw new CommonQueryRunnerException(
      'Notifications are created by the server only',
      CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
      {
        userFriendlyMessage: msg`As notificações são criadas pelo sistema.`,
      },
    );
  }

  // Pela tela só se marca como lida (ou não lida); a hora é do servidor
  prepareUpdateData(
    authContext: WorkspaceAuthContext,
    data: Record<string, unknown> | undefined,
  ): void {
    if (isUnrestricted(authContext) || !isDefined(data)) {
      return;
    }

    const otherField = Object.keys(data).find(
      (fieldName) =>
        !PRECATUR_NOTIFICATION_USER_EDITABLE_FIELD_NAMES.includes(fieldName),
    );

    if (isDefined(otherField)) {
      throw new CommonQueryRunnerException(
        `Notification field ${otherField} cannot be edited`,
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Só dá para marcar a notificação como lida.`,
        },
      );
    }

    if (isDefined(data[PRECATUR_NOTIFICATION_READ_AT_FIELD_NAME])) {
      data[PRECATUR_NOTIFICATION_READ_AT_FIELD_NAME] = new Date().toISOString();
    }
  }

  // Uma notificação pelo id: precisa ser de quem está logado
  async validateOwnRecord(
    authContext: WorkspaceAuthContext,
    recordId: string,
    withDeleted: boolean,
  ): Promise<void> {
    const memberId = this.getPersonMemberId(authContext);

    if (!isDefined(memberId)) {
      return;
    }

    const workspaceId = authContext.workspace.id;
    const notification =
      await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        async () => {
          const repository = await this.globalWorkspaceOrmManager.getRepository<
            Record<string, unknown>
          >(workspaceId, PRECATUR_NOTIFICATION_OBJECT_NAME, {
            shouldBypassPermissionChecks: true,
          });

          return repository.findOne({ where: { id: recordId }, withDeleted });
        },
        buildSystemAuthContext(workspaceId),
      );

    if (
      !isDefined(notification) ||
      notification[PRECATUR_NOTIFICATION_RECIPIENT_FIELD_NAME] !== memberId
    ) {
      throw new CommonQueryRunnerException(
        `Notification ${recordId} belongs to someone else`,
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Esta notificação não é sua.`,
        },
      );
    }
  }

  // Pessoa logada → id do membro; chave de API/sistema → indefinido (livre).
  // Qualquer outro tipo de acesso (ex.: fluxo de trabalho) não mexe no sino.
  private getPersonMemberId(
    authContext: WorkspaceAuthContext,
  ): string | undefined {
    if (isUnrestricted(authContext)) {
      return undefined;
    }

    if (!isUserAuthContext(authContext)) {
      throw new CommonQueryRunnerException(
        'Notifications require a workspace member',
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Notificações exigem um usuário do workspace.`,
        },
      );
    }

    return authContext.workspaceMemberId;
  }
}
