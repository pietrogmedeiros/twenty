import { Injectable, Logger } from '@nestjs/common';

import { isDefined } from 'twenty-shared/utils';
import { Between, In, IsNull, LessThan, Not } from 'typeorm';

import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import {
  buildPrecaturActor,
  getPrecaturMemberFullName,
  type PrecaturActorMember,
} from 'src/modules/precatur-actor/utils/build-precatur-actor.util';
import {
  PRECATUR_NOTIFICATION_OBJECT_NAME,
  PRECATUR_NOTIFICATION_READ_RETENTION_IN_MS,
  PRECATUR_NOTIFICATION_RETENTION_IN_MS,
  PRECATUR_NOTIFICATION_TASK_WINDOW_IN_MS,
  PRECATUR_NOTIFICATION_TITLE_MAX_LENGTH,
} from 'src/modules/precatur-notifications/constants/precatur-notification.constants';
import {
  type PrecaturNotificationDTO,
  type PrecaturNotificationsDTO,
} from 'src/modules/precatur-notifications/dtos/precatur-notifications.dto';
import {
  buildPrecaturTaskDueNotification,
  type PrecaturNotificationInput,
  type PrecaturNotificationTask,
} from 'src/modules/precatur-notifications/utils/build-precatur-notifications.util';

type NotificationRecord = {
  id: string;
  name?: string | null;
  destinatarioId?: string | null;
  tipo?: string | null;
  texto?: string | null;
  caminho?: string | null;
  autorNome?: string | null;
  lidaEm?: Date | string | null;
  chave?: string | null;
  createdAt?: Date | string;
  updatedBy?: unknown;
};

// Workspace sem o objeto `notificacao` (o sino não foi instalado ali) é o
// caso normal de "não grava"; outro erro precisa aparecer no log
const isMissingNotificationObjectError = (error: unknown) =>
  error instanceof Error &&
  /notificacao/i.test(error.message) &&
  /not found|does not exist|não/i.test(error.message);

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
      this.logFailure('Notificações não gravadas', workspaceId, error);

      return 0;
    }
  }

  // O sino de quem está logado: as mais recentes e o total de não lidas
  async listForMember({
    workspaceId,
    workspaceMemberId,
    limit,
  }: {
    workspaceId: string;
    workspaceMemberId: string;
    limit: number;
  }): Promise<PrecaturNotificationsDTO> {
    try {
      return await this.inSystemContext(workspaceId, async () => {
        const repository = await this.getRepository(workspaceId);
        const [records, unreadCount] = await Promise.all([
          repository.find({
            where: { destinatarioId: workspaceMemberId },
            order: { createdAt: 'DESC' },
            take: limit,
          }),
          repository.count({
            where: { destinatarioId: workspaceMemberId, lidaEm: IsNull() },
          }),
        ]);

        return {
          enabled: true,
          unreadCount,
          items: records.map(toNotificationDTO),
        };
      });
    } catch (error) {
      this.logFailure('Sino indisponível', workspaceId, error);

      return { enabled: false, unreadCount: 0, items: [] };
    }
  }

  // Marca como lidas as da pessoa (todas, ou só os ids pedidos)
  async markAsReadForMember({
    workspaceId,
    workspaceMemberId,
    ids,
  }: {
    workspaceId: string;
    workspaceMemberId: string;
    ids: string[] | null;
  }): Promise<number> {
    if (isDefined(ids) && ids.length === 0) {
      return 0;
    }

    return this.inSystemContext(workspaceId, async () => {
      const repository = await this.getRepository(workspaceId);
      const where = {
        destinatarioId: workspaceMemberId,
        lidaEm: IsNull(),
        ...(isDefined(ids) ? { id: In(ids) } : {}),
      };
      const unread = await repository.count({ where });

      if (unread === 0) {
        return 0;
      }

      await repository.update(where, {
        lidaEm: new Date().toISOString(),
        updatedBy: buildPrecaturActor(null),
      });

      return unread;
    });
  }

  // Limpeza: lidas há mais de 90 dias e qualquer uma com mais de 180
  async deleteOld(workspaceId: string, now: Date): Promise<void> {
    try {
      await this.inSystemContext(workspaceId, async () => {
        const repository = await this.getRepository(workspaceId);

        await repository.delete({
          lidaEm: LessThan(
            new Date(
              now.getTime() - PRECATUR_NOTIFICATION_READ_RETENTION_IN_MS,
            ),
          ),
        });
        await repository.delete({
          createdAt: LessThan(
            new Date(now.getTime() - PRECATUR_NOTIFICATION_RETENTION_IN_MS),
          ),
        });
      });
    } catch (error) {
      this.logFailure('Limpeza do sino falhou', workspaceId, error);
    }
  }

  private getRepository(workspaceId: string) {
    return this.globalWorkspaceOrmManager.getRepository<NotificationRecord>(
      workspaceId,
      PRECATUR_NOTIFICATION_OBJECT_NAME,
      { shouldBypassPermissionChecks: true },
    );
  }

  private logFailure(context: string, workspaceId: string, error: unknown) {
    const message = `${context} no workspace ${workspaceId}: ${error instanceof Error ? error.message : String(error)}`;

    if (isMissingNotificationObjectError(error)) {
      this.logger.debug(message);
    } else {
      this.logger.warn(message);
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

const toIsoOrNull = (value: Date | string | null | undefined) =>
  isDefined(value) ? new Date(value) : null;

const toNotificationDTO = (
  record: NotificationRecord,
): PrecaturNotificationDTO => ({
  id: record.id,
  titulo: record.name ?? null,
  tipo: record.tipo ?? null,
  texto: record.texto ?? null,
  caminho: record.caminho ?? null,
  autorNome: record.autorNome ?? null,
  lidaEm: toIsoOrNull(record.lidaEm),
  createdAt: toIsoOrNull(record.createdAt) ?? new Date(0),
});
