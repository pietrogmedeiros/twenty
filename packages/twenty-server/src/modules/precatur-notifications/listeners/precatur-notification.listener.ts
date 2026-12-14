import { Injectable, Logger } from '@nestjs/common';

import {
  type ObjectRecordCreateEvent,
  type ObjectRecordUpdateEvent,
} from 'twenty-shared/database-events';
import { isDefined } from 'twenty-shared/utils';

import { OnDatabaseBatchEvent } from 'src/engine/api/graphql/graphql-query-runner/decorators/on-database-batch-event.decorator';
import { DatabaseEventAction } from 'src/engine/api/graphql/graphql-query-runner/enums/database-event-action';
import { type WorkspaceEventBatch } from 'src/engine/workspace-event-emitter/types/workspace-event-batch.type';
import { PRECATUR_CHAT_MESSAGE_OBJECT_NAME } from 'src/modules/precatur-chat/constants/precatur-chat-object-names.constant';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';
import { PRECATUR_NOTIFICATION_RECORD_OWNER_FIELDS } from 'src/modules/precatur-notifications/constants/precatur-notification.constants';
import { PrecaturNotificationService } from 'src/modules/precatur-notifications/services/precatur-notification.service';
import {
  buildPrecaturChatNotifications,
  buildPrecaturRecordAssignedNotification,
  buildPrecaturTaskAssignedNotification,
  type PrecaturNotificationChatMessage,
  type PrecaturNotificationInput,
  type PrecaturNotificationTask,
} from 'src/modules/precatur-notifications/utils/build-precatur-notifications.util';

type OwnedRecord = Record<string, unknown> & {
  id: string;
  name?: string | null;
};

type TaskRecord = PrecaturNotificationTask & {
  createdBy?: { name?: string | null } | null;
};

// Precatur: o que acende o sino.
//  - Chat: @menção e resposta à minha mensagem.
//  - Tarefa: criada/passada para mim (o prazo é da rotina agendada). Tarefa
//    não aparece no chat, como no Bitrix.
//  - Card: negócio ou análise que passou a ser meu (rodízio, troca manual).
// Quem fez a ação não avisa a si mesmo. Modo migração não avisa ninguém.
@Injectable()
export class PrecaturNotificationListener {
  private readonly logger = new Logger(PrecaturNotificationListener.name);

  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturNotificationService: PrecaturNotificationService,
  ) {}

  @OnDatabaseBatchEvent(
    PRECATUR_CHAT_MESSAGE_OBJECT_NAME,
    DatabaseEventAction.CREATED,
  )
  async handleChatMessageCreated(
    payload: WorkspaceEventBatch<
      ObjectRecordCreateEvent<PrecaturNotificationChatMessage>
    >,
  ) {
    await this.run(payload.workspaceId, async () =>
      payload.events.flatMap((event) =>
        buildPrecaturChatNotifications(
          event.properties.after,
          event.workspaceMemberId,
        ),
      ),
    );
  }

  @OnDatabaseBatchEvent('task', DatabaseEventAction.CREATED)
  async handleTaskCreated(
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<TaskRecord>>,
  ) {
    await this.run(payload.workspaceId, () =>
      this.buildTaskNotifications(
        payload.workspaceId,
        false,
        payload.events.map((event) => ({
          task: event.properties.after,
          actorWorkspaceMemberId: event.workspaceMemberId,
        })),
      ),
    );
  }

  @OnDatabaseBatchEvent('task', DatabaseEventAction.UPDATED)
  async handleTaskUpdated(
    payload: WorkspaceEventBatch<ObjectRecordUpdateEvent<TaskRecord>>,
  ) {
    await this.run(payload.workspaceId, () =>
      this.buildTaskNotifications(
        payload.workspaceId,
        true,
        payload.events
          // O "diff" do evento não traz campos de ligação (responsável):
          // compara o antes e o depois
          .filter(
            (event) =>
              (event.properties.before?.assigneeId ?? null) !==
              (event.properties.after?.assigneeId ?? null),
          )
          .map((event) => ({
            task: event.properties.after,
            actorWorkspaceMemberId: event.workspaceMemberId,
          })),
      ),
    );
  }

  @OnDatabaseBatchEvent('negociacao', DatabaseEventAction.CREATED)
  async handleDealCreated(
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<OwnedRecord>>,
  ) {
    await this.handleOwnerCreated('negociacao', payload);
  }

  @OnDatabaseBatchEvent('negociacao', DatabaseEventAction.UPDATED)
  async handleDealUpdated(
    payload: WorkspaceEventBatch<ObjectRecordUpdateEvent<OwnedRecord>>,
  ) {
    await this.handleOwnerUpdated('negociacao', payload);
  }

  @OnDatabaseBatchEvent('analiseJuridica', DatabaseEventAction.CREATED)
  async handleAnalysisCreated(
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<OwnedRecord>>,
  ) {
    await this.handleOwnerCreated('analiseJuridica', payload);
  }

  @OnDatabaseBatchEvent('analiseJuridica', DatabaseEventAction.UPDATED)
  async handleAnalysisUpdated(
    payload: WorkspaceEventBatch<ObjectRecordUpdateEvent<OwnedRecord>>,
  ) {
    await this.handleOwnerUpdated('analiseJuridica', payload);
  }

  private async handleOwnerCreated(
    objectNameSingular: string,
    payload: WorkspaceEventBatch<ObjectRecordCreateEvent<OwnedRecord>>,
  ) {
    const { ownerFieldName } =
      PRECATUR_NOTIFICATION_RECORD_OWNER_FIELDS[objectNameSingular];

    await this.run(payload.workspaceId, () =>
      this.buildOwnerNotifications(
        payload.workspaceId,
        objectNameSingular,
        payload.events.map((event) => ({
          record: event.properties.after,
          ownerId: event.properties.after?.[ownerFieldName] as
            | string
            | null
            | undefined,
          actorWorkspaceMemberId: event.workspaceMemberId,
        })),
      ),
    );
  }

  private async handleOwnerUpdated(
    objectNameSingular: string,
    payload: WorkspaceEventBatch<ObjectRecordUpdateEvent<OwnedRecord>>,
  ) {
    const { ownerFieldName } =
      PRECATUR_NOTIFICATION_RECORD_OWNER_FIELDS[objectNameSingular];

    await this.run(payload.workspaceId, () =>
      this.buildOwnerNotifications(
        payload.workspaceId,
        objectNameSingular,
        payload.events
          // O "diff" do evento não traz campos de ligação (responsável):
          // compara o antes e o depois
          .filter(
            (event) =>
              (event.properties.before?.[ownerFieldName] ?? null) !==
              (event.properties.after?.[ownerFieldName] ?? null),
          )
          .map((event) => ({
            record: event.properties.after,
            ownerId: event.properties.after?.[ownerFieldName] as
              | string
              | null
              | undefined,
            actorWorkspaceMemberId: event.workspaceMemberId,
          })),
      ),
    );
  }

  private async buildTaskNotifications(
    workspaceId: string,
    isReassignment: boolean,
    items: {
      task: TaskRecord;
      actorWorkspaceMemberId: string | undefined;
    }[],
  ): Promise<PrecaturNotificationInput[]> {
    const getMemberName = this.memberNameLookup(workspaceId);
    const notifications: PrecaturNotificationInput[] = [];

    for (const { task, actorWorkspaceMemberId } of items) {
      // Filtros baratos antes de buscar o nome de quem fez a ação
      if (
        !isDefined(task?.assigneeId) ||
        task.assigneeId === actorWorkspaceMemberId
      ) {
        continue;
      }

      const notification = buildPrecaturTaskAssignedNotification({
        task,
        actorWorkspaceMemberId,
        // Tarefa criada pelo rodízio (chave de API) fica sem nome
        actorName: await getMemberName(actorWorkspaceMemberId),
        isReassignment,
      });

      if (isDefined(notification)) {
        notifications.push(notification);
      }
    }

    return notifications;
  }

  private async buildOwnerNotifications(
    workspaceId: string,
    objectNameSingular: string,
    items: {
      record: OwnedRecord;
      ownerId: string | null | undefined;
      actorWorkspaceMemberId: string | undefined;
    }[],
  ): Promise<PrecaturNotificationInput[]> {
    const { title } =
      PRECATUR_NOTIFICATION_RECORD_OWNER_FIELDS[objectNameSingular];
    const getMemberName = this.memberNameLookup(workspaceId);
    const notifications: PrecaturNotificationInput[] = [];

    for (const { record, ownerId, actorWorkspaceMemberId } of items) {
      if (
        !isDefined(record) ||
        !isDefined(ownerId) ||
        ownerId === actorWorkspaceMemberId
      ) {
        continue;
      }

      const notification = buildPrecaturRecordAssignedNotification({
        objectNameSingular,
        title,
        record,
        ownerId,
        actorWorkspaceMemberId,
        actorName: await getMemberName(actorWorkspaceMemberId),
      });

      if (isDefined(notification)) {
        notifications.push(notification);
      }
    }

    return notifications;
  }

  // Um lote (ex.: troca em massa) busca o nome de cada pessoa uma vez só
  private memberNameLookup(workspaceId: string) {
    const cache = new Map<string, Promise<string | undefined>>();

    return (workspaceMemberId: string | undefined) => {
      if (!isDefined(workspaceMemberId)) {
        return Promise.resolve(undefined);
      }

      if (!cache.has(workspaceMemberId)) {
        cache.set(
          workspaceMemberId,
          this.precaturNotificationService.getMemberName(
            workspaceId,
            workspaceMemberId,
          ),
        );
      }

      return cache.get(workspaceMemberId) as Promise<string | undefined>;
    };
  }

  // Aviso nunca derruba a gravação que o disparou
  private async run(
    workspaceId: string,
    build: () =>
      | PrecaturNotificationInput[]
      | Promise<PrecaturNotificationInput[]>,
  ) {
    try {
      if (await this.precaturMigrationModeService.isActive(workspaceId)) {
        return;
      }

      const notifications = await build();

      if (notifications.length > 0) {
        await this.precaturNotificationService.create(
          workspaceId,
          notifications,
        );
      }
    } catch (error) {
      this.logger.warn(
        `Notificação não gerada no workspace ${workspaceId}: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  }
}
