import { Injectable, Logger } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';
import { Between, In, IsNull, Not } from 'typeorm';

import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import {
  buildPrecaturActor,
  getPrecaturMemberFullName,
  type PrecaturActorMember,
} from 'src/modules/precatur-actor/utils/build-precatur-actor.util';
import {
  PRECATUR_NOTIFICATION_OBJECT_NAME,
  PRECATUR_NOTIFICATION_TASK_WINDOW_IN_MS,
  PRECATUR_NOTIFICATION_TITLE_MAX_LENGTH,
} from 'src/modules/precatur-notifications/constants/precatur-notification.constants';
import {
  buildPrecaturTaskDueNotification,
  type PrecaturNotificationInput,
  type PrecaturNotificationTask,
} from 'src/modules/precatur-notifications/utils/build-precatur-notifications.util';

type NotificationRecord = {
  id: string;
  destinatarioId?: string | null;
  chave?: string | null;
};

// Precatur: grava os avisos do sino. Só o servidor cria notificação (as
// pessoas só leem e marcam como lidas as próprias). Workspace sem o objeto
// (criar-chat.mjs não rodou) não gera nada e não quebra quem chamou.
@Injectable()
export class PrecaturNotificationService {
  private readonly logger = new Logger(PrecaturNotificationService.name);

  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
  ) {}

  async create(
    workspaceId: string,
    inputs: PrecaturNotificationInput[],
  ): Promise<number> {
    const valid = inputs.filter((input) => isDefined(input.destinatarioId));

    if (valid.length === 0) {
      return 0;
    }

    try {
      return await this.inSystemContext(workspaceId, async () => {
        const repository =
          await this.globalWorkspaceOrmManager.getRepository<NotificationRecord>(
            workspaceId,
            PRECATUR_NOTIFICATION_OBJECT_NAME,
            { shouldBypassPermissionChecks: true },
          );

        // A mesma chave não gera dois avisos (rotina de prazo a cada 15 min,
        // evento repetido)
        const keys = [
          ...new Set(valid.map((input) => input.chave).filter(isDefined)),
        ];
        const existingKeys = new Set(
          keys.length > 0
            ? (
                await repository.find({
                  where: { chave: In(keys) },
                  withDeleted: true,
                })
              ).map((notification) => notification.chave)
            : [],
        );

        const seen = new Set<string>();
        const toCreate = valid.filter((input) => {
          if (!isDefined(input.chave)) {
            return true;
          }

          if (existingKeys.has(input.chave) || seen.has(input.chave)) {
            return false;
          }

          seen.add(input.chave);

          return true;
        });

        if (toCreate.length === 0) {
          return 0;
        }

        // Objeto custom: sem o autor o banco recusa o insert
        const actor = buildPrecaturActor(null);

        await repository.insert(
          toCreate.map((input) => ({
            name: input.titulo.slice(0, PRECATUR_NOTIFICATION_TITLE_MAX_LENGTH),
            destinatarioId: input.destinatarioId,
            tipo: input.tipo,
            texto: input.texto ?? null,
            caminho: input.link ?? null,
            objeto: input.objeto ?? null,
            registroId: input.registroId ?? null,
            autorNome: input.autorNome ?? null,
            chave: input.chave ?? null,
            lidaEm: null,
            createdBy: actor,
            updatedBy: actor,
          })),
        );

        return toCreate.length;
      });
    } catch (error) {
      this.logger.debug(
        `Notificações não gravadas no workspace ${workspaceId}: ${error instanceof Error ? error.message : String(error)}`,
      );

      return 0;
    }
  }

  // Rotina de prazo: tarefas abertas com prazo nas próximas 24 h ou vencidas
  // há menos de 24 h
  async notifyTaskDue(workspaceId: string, now: Date): Promise<number> {
    const tasks = await this.inSystemContext(workspaceId, async () => {
      const repository =
        await this.globalWorkspaceOrmManager.getRepository<PrecaturNotificationTask>(
          workspaceId,
          'task',
          { shouldBypassPermissionChecks: true },
        );

      return repository.find({
        where: {
          assigneeId: Not(IsNull()),
          dueAt: Between(
            new Date(now.getTime() - PRECATUR_NOTIFICATION_TASK_WINDOW_IN_MS),
            new Date(now.getTime() + PRECATUR_NOTIFICATION_TASK_WINDOW_IN_MS),
          ),
        },
      });
    });

    return this.create(
      workspaceId,
      tasks
        .map((task) => buildPrecaturTaskDueNotification(task, now))
        .filter(isDefined),
    );
  }

  // Nome de quem fez a ação ("Ana criou uma tarefa para você")
  async getMemberName(
    workspaceId: string,
    workspaceMemberId: string | null | undefined,
  ): Promise<string | undefined> {
    if (!isDefined(workspaceMemberId)) {
      return undefined;
    }

    try {
      return await this.inSystemContext(workspaceId, async () => {
        const repository =
          await this.globalWorkspaceOrmManager.getRepository<PrecaturActorMember>(
            workspaceId,
            'workspaceMember',
            { shouldBypassPermissionChecks: true },
          );
        const member = await repository.findOne({
          where: { id: workspaceMemberId },
        });

        return getPrecaturMemberFullName(member);
      });
    } catch {
      return undefined;
    }
  }

  private inSystemContext<T>(workspaceId: string, callback: () => Promise<T>) {
    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      callback,
      buildSystemAuthContext(workspaceId),
    );
  }
}
