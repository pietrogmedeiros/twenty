import { Injectable } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { buildCreatedByFromFullNameMetadata } from 'src/engine/core-modules/actor/utils/build-created-by-from-full-name-metadata.util';
import { isUserAuthContext } from 'src/engine/core-modules/auth/guards/is-user-auth-context.guard';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { findFlatEntityByIdInFlatEntityMaps } from 'src/engine/metadata-modules/flat-entity/utils/find-flat-entity-by-id-in-flat-entity-maps.util';
import { buildFieldMapsFromFlatObjectMetadata } from 'src/engine/metadata-modules/flat-field-metadata/utils/build-field-maps-from-flat-object-metadata.util';
import { buildObjectIdByNameMaps } from 'src/engine/metadata-modules/flat-object-metadata/utils/build-object-id-by-name-maps.util';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import {
  PRECATUR_CHAT_CLIENT_STRIPPED_FIELD_NAMES,
  PRECATUR_CHAT_LOCKED_FIELD_NAMES,
  PRECATUR_CHAT_PREVIOUS_VERSIONS_FIELD_NAME,
} from 'src/modules/precatur-chat/constants/precatur-chat-edit-window.constant';
import { PRECATUR_CHAT_MESSAGE_OBJECT_NAME } from 'src/modules/precatur-chat/constants/precatur-chat-object-names.constant';
import {
  buildPrecaturChatPreviousVersions,
  type PrecaturChatVersionedMessage,
} from 'src/modules/precatur-chat/utils/build-precatur-chat-previous-versions.util';
import {
  getPrecaturChatEditError,
  type PrecaturChatEditableMessage,
} from 'src/modules/precatur-chat/utils/get-precatur-chat-edit-error.util';

type MessageRecord = PrecaturChatEditableMessage &
  PrecaturChatVersionedMessage & { id: string };

// Precatur: travas do chat para pessoas (usuário logado). Só o autor edita a
// própria mensagem (até 15 min) e só o autor apaga/restaura. Chave de API e
// sistema (rodízio, automações, correção pelo admin) não passam por aqui.
@Injectable()
export class PrecaturChatMessageEditGuardService {
  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
  ) {}

  // Criação: autor e "editada" vêm do servidor, e "criar ou atualizar"
  // (upsert) não vale, porque regravaria a mensagem de outra pessoa sem
  // passar pela trava da edição
  prepareCreate({
    authContext,
    records,
    upsert,
  }: {
    authContext: WorkspaceAuthContext;
    records: Record<string, unknown>[];
    upsert: boolean | undefined;
  }): void {
    if (authContext.type !== 'user') {
      return;
    }

    if (upsert === true) {
      throw new CommonQueryRunnerException(
        'Chat messages cannot be upserted',
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Mensagens do chat não podem ser regravadas.`,
        },
      );
    }

    for (const record of records) {
      for (const fieldName of PRECATUR_CHAT_CLIENT_STRIPPED_FIELD_NAMES) {
        delete record[fieldName];
      }

      // O Twenty mantém o autor vindo do navegador quando ele traz nome; aqui
      // o autor é sempre quem está logado
      if (isUserAuthContext(authContext)) {
        record.createdBy = buildCreatedByFromFullNameMetadata({
          fullNameMetadata: authContext.workspaceMember.name,
          workspaceMemberId: authContext.workspaceMemberId,
        });
      }
    }
  }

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

    const messages = await this.findMessages({
      authContext,
      recordIds,
      withDeleted: false,
    });

    const now = Date.now();

    for (const message of messages) {
      const error = getPrecaturChatEditError({
        message,
        workspaceMemberId: authContext.workspaceMemberId,
        now,
      });

      if (error === 'NOT_AUTHOR') {
        this.throwNotAuthor(message.id);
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

    // Versões guardadas por mensagem: uma edição por vez
    if (messages.length > 1) {
      throw new CommonQueryRunnerException(
        'Chat message edit must target a single message',
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Edite uma mensagem por vez.`,
        },
      );
    }

    const [message] = messages;

    // O texto substituído fica guardado na própria mensagem ("editada" abre o
    // original). Só quando o texto muda e o campo já foi criado.
    if (
      message !== undefined &&
      'body' in data &&
      data.body !== message.body &&
      (await this.hasPreviousVersionsField(authContext.workspace.id))
    ) {
      data[PRECATUR_CHAT_PREVIOUS_VERSIONS_FIELD_NAME] =
        buildPrecaturChatPreviousVersions(message);
    }

    // A marca "editada" é do servidor: o navegador não escolhe a hora nem
    // consegue editar sem deixar a marca
    data.editedAt = new Date(now).toISOString();
  }

  private async hasPreviousVersionsField(workspaceId: string) {
    const { flatObjectMetadataMaps, flatFieldMetadataMaps } =
      await this.flatEntityMapsCacheService.getOrRecomputeManyOrAllFlatEntityMaps(
        {
          workspaceId,
          flatMapsKeys: ['flatObjectMetadataMaps', 'flatFieldMetadataMaps'],
        },
      );

    const objectId = buildObjectIdByNameMaps(flatObjectMetadataMaps)
      .idByNameSingular[PRECATUR_CHAT_MESSAGE_OBJECT_NAME];
    const flatObjectMetadata = isDefined(objectId)
      ? findFlatEntityByIdInFlatEntityMaps({
          flatEntityId: objectId,
          flatEntityMaps: flatObjectMetadataMaps,
        })
      : undefined;

    if (!isDefined(flatObjectMetadata)) {
      return false;
    }

    const { fieldIdByName } = buildFieldMapsFromFlatObjectMetadata(
      flatFieldMetadataMaps,
      flatObjectMetadata,
    );

    return PRECATUR_CHAT_PREVIOUS_VERSIONS_FIELD_NAME in fieldIdByName;
  }

  // Apagar, restaurar e destruir: só o autor, sem prazo
  async validateAuthorOnly({
    authContext,
    recordIds,
    withDeleted,
  }: {
    authContext: WorkspaceAuthContext;
    recordIds: string[] | null;
    withDeleted: boolean;
  }): Promise<void> {
    if (authContext.type !== 'user') {
      return;
    }

    const messages = await this.findMessages({
      authContext,
      recordIds,
      withDeleted,
    });

    for (const message of messages) {
      const authorId = message.createdBy?.workspaceMemberId ?? null;

      if (authorId === null || authorId !== authContext.workspaceMemberId) {
        this.throwNotAuthor(message.id);
      }
    }
  }

  private async findMessages({
    authContext,
    recordIds,
    withDeleted,
  }: {
    authContext: WorkspaceAuthContext;
    recordIds: string[] | null;
    withDeleted: boolean;
  }): Promise<MessageRecord[]> {
    if (recordIds === null || recordIds.length === 0) {
      throw new CommonQueryRunnerException(
        'Chat message change requires explicit record ids',
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Altere uma mensagem por vez.`,
        },
      );
    }

    const workspaceId = authContext.workspace.id;

    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const repository =
          await this.globalWorkspaceOrmManager.getRepository<MessageRecord>(
            workspaceId,
            PRECATUR_CHAT_MESSAGE_OBJECT_NAME,
            { shouldBypassPermissionChecks: true },
          );

        return repository.find({
          where: { id: In(recordIds) },
          withDeleted,
        });
      },
      buildSystemAuthContext(workspaceId),
    );
  }

  private throwNotAuthor(messageId: string): never {
    throw new CommonQueryRunnerException(
      `Chat message ${messageId} can only be changed by its author`,
      CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
      {
        userFriendlyMessage: msg`Só quem escreveu a mensagem pode alterá-la.`,
      },
    );
  }
}
