import { Injectable, Logger } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';
import { MoreThan, Not } from 'typeorm';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import {
  buildPrecaturActor,
  getPrecaturMemberFullName,
  type PrecaturActorMember,
} from 'src/modules/precatur-actor/utils/build-precatur-actor.util';
import { buildPrecaturChatReplySnapshot } from 'src/modules/precatur-chat/utils/build-precatur-chat-reply-forward.util';
import {
  PRECATUR_DIRECT_CONVERSATION_OBJECT_NAME,
  PRECATUR_DIRECT_CONVERSATIONS_LIMIT,
  PRECATUR_DIRECT_MESSAGE_MAX_LENGTH,
  PRECATUR_DIRECT_MESSAGE_OBJECT_NAME,
  PRECATUR_DIRECT_MESSAGES_LIMIT,
  PRECATUR_DIRECT_NAME_MAX_LENGTH,
  PRECATUR_DIRECT_PREVIEW_MAX_LENGTH,
} from 'src/modules/precatur-direct-chat/constants/precatur-direct-chat.constants';
import {
  type PrecaturDirectConversationDTO,
  type PrecaturDirectConversationsDTO,
  type PrecaturDirectMessageDTO,
  type PrecaturDirectThreadDTO,
} from 'src/modules/precatur-direct-chat/dtos/precatur-direct-chat.dto';
import {
  getPrecaturDirectPair,
  type PrecaturDirectPair,
} from 'src/modules/precatur-direct-chat/utils/get-precatur-direct-pair.util';

type ConversationRecord = {
  id: string;
  name?: string | null;
  createdBy?: unknown;
  updatedBy?: unknown;
  membroAId: string | null;
  membroBId: string | null;
  ultimaMensagemEm: Date | string | null;
  ultimaMensagemTexto: string | null;
  ultimaMensagemAutorId: string | null;
  lidoAteA: Date | string | null;
  lidoAteB: Date | string | null;
};

type DirectMessageRecord = {
  id: string;
  name?: string | null;
  updatedBy?: unknown;
  conversaDiretaId: string | null;
  autorId: string | null;
  body: string | null;
  // Gravado como JSON cru (RAW_JSON)
  respondeTrecho: object | null;
  attachmentIds?: string[] | null;
  createdAt: Date | string;
  createdBy?: {
    workspaceMemberId?: string | null;
    name?: string | null;
  } | null;
};

const toDate = (value: Date | string | null | undefined) =>
  isDefined(value) ? new Date(value) : null;

const buildPreview = (text: string, maxLength: number) => {
  const flat = text.replace(/\s+/g, ' ').trim();

  return flat.length > maxLength
    ? `${flat.slice(0, maxLength).trimEnd()}…`
    : flat;
};

// Workspace sem a conversa direta instalada é o caso normal de "desligado"
const isMissingObjectError = (error: unknown) =>
  error instanceof Error &&
  /(conversaDireta|mensagemDireta)/i.test(error.message) &&
  /not found|does not exist/i.test(error.message);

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

// Precatur: conversa direta. Toda leitura e escrita parte de quem está logado
// e do par (eu + a outra pessoa): não há como pedir a conversa de terceiros,
// porque o id da conversa é calculado a partir do próprio membro logado.
@Injectable()
export class PrecaturDirectChatService {
  private readonly logger = new Logger(PrecaturDirectChatService.name);

  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
  ) {}

  async listConversations({
    workspaceId,
    workspaceMemberId,
  }: {
    workspaceId: string;
    workspaceMemberId: string;
  }): Promise<PrecaturDirectConversationsDTO> {
    try {
      return await this.inSystemContext(workspaceId, async () => {
        const conversationRepository =
          await this.getConversationRepository(workspaceId);
        const messageRepository = await this.getMessageRepository(workspaceId);
        const own = workspaceMemberId.toLowerCase();

        const conversations = await conversationRepository.find({
          where: [{ membroAId: own }, { membroBId: own }],
          order: { ultimaMensagemEm: 'DESC' },
          take: PRECATUR_DIRECT_CONVERSATIONS_LIMIT,
        });

        const items: PrecaturDirectConversationDTO[] = [];

        for (const conversation of conversations) {
          // Conversa criada sem nenhuma mensagem enviada não aparece
          if (!isDefined(conversation.ultimaMensagemEm)) {
            continue;
          }

          const isOwnSideA = conversation.membroAId === own;
          const otherMemberId = isOwnSideA
            ? conversation.membroBId
            : conversation.membroAId;

          if (!isDefined(otherMemberId)) {
            continue;
          }

          const ownLastReadAt = toDate(
            isOwnSideA ? conversation.lidoAteA : conversation.lidoAteB,
          );
          const lastMessageAt = toDate(conversation.ultimaMensagemEm);
          const hasUnread =
            conversation.ultimaMensagemAutorId !== own &&
            isDefined(lastMessageAt) &&
            (!isDefined(ownLastReadAt) || lastMessageAt > ownLastReadAt);

          const unreadCount = hasUnread
            ? await messageRepository.count({
                where: {
                  conversaDiretaId: conversation.id,
                  autorId: Not(own),
                  ...(isDefined(ownLastReadAt)
                    ? { createdAt: MoreThan(ownLastReadAt) }
                    : {}),
                },
              })
            : 0;

          items.push({
            id: conversation.id,
            otherMemberId,
            lastMessageAt,
            lastMessagePreview: conversation.ultimaMensagemTexto,
            lastMessageAuthorId: conversation.ultimaMensagemAutorId,
            unreadCount,
          });
        }

        return { enabled: true, items };
      });
    } catch (error) {
      this.logFailure('Conversas diretas indisponíveis', workspaceId, error);

      return { enabled: false, items: [] };
    }
  }

  async getThread({
    workspaceId,
    workspaceMemberId,
    otherMemberId,
  }: {
    workspaceId: string;
    workspaceMemberId: string;
    otherMemberId: string;
  }): Promise<PrecaturDirectThreadDTO> {
    const pair = getPrecaturDirectPair(workspaceMemberId, otherMemberId);

    try {
      return await this.inSystemContext(workspaceId, async () => {
        const conversation = await (
          await this.getConversationRepository(workspaceId)
        ).findOne({ where: { id: pair.conversationId } });

        if (!isDefined(conversation)) {
          return {
            enabled: true,
            conversationId: null,
            otherLastReadAt: null,
            messages: [],
          };
        }

        const messages = await (
          await this.getMessageRepository(workspaceId)
        ).find({
          where: { conversaDiretaId: pair.conversationId },
          order: { createdAt: 'DESC' },
          take: PRECATUR_DIRECT_MESSAGES_LIMIT,
        });

        return {
          enabled: true,
          conversationId: conversation.id,
          otherLastReadAt: toDate(
            pair.ownSide === 'A'
              ? conversation.lidoAteB
              : conversation.lidoAteA,
          ),
          messages: messages.reverse().map(toMessageDTO),
        };
      });
    } catch (error) {
      this.logFailure('Conversa direta indisponível', workspaceId, error);

      return {
        enabled: false,
        conversationId: null,
        otherLastReadAt: null,
        messages: [],
      };
    }
  }

  async send({
    workspaceId,
    workspaceMemberId,
    otherMemberId,
    body,
    replyToMessageId,
  }: {
    workspaceId: string;
    workspaceMemberId: string;
    otherMemberId: string;
    body: string;
    replyToMessageId: string | null;
  }): Promise<PrecaturDirectMessageDTO> {
    const text = body.trim();

    if (text.length === 0) {
      throwInvalid(
        'Direct message body is empty',
        msg`Escreva uma mensagem antes de enviar.`,
      );
    }

    if (text.length > PRECATUR_DIRECT_MESSAGE_MAX_LENGTH) {
      throwInvalid(
        'Direct message body is too long',
        msg`A mensagem passou do tamanho máximo.`,
      );
    }

    if (workspaceMemberId.toLowerCase() === otherMemberId.toLowerCase()) {
      throwInvalid(
        'Direct conversation needs another person',
        msg`Escolha outra pessoa para conversar.`,
      );
    }

    const pair = getPrecaturDirectPair(workspaceMemberId, otherMemberId);

    return this.inSystemContext(workspaceId, async () => {
      const memberRepository =
        await this.globalWorkspaceOrmManager.getRepository<PrecaturActorMember>(
          workspaceId,
          'workspaceMember',
          { shouldBypassPermissionChecks: true },
        );
      const [author, other] = await Promise.all([
        memberRepository.findOne({ where: { id: workspaceMemberId } }),
        memberRepository.findOne({ where: { id: otherMemberId } }),
      ]);

      // A outra pessoa precisa ser do mesmo workspace
      if (!isDefined(author) || !isDefined(other)) {
        throwInvalid(
          'Direct conversation member not found',
          msg`Pessoa não encontrada neste CRM.`,
        );
      }

      const actor = buildPrecaturActor(author);
      const conversationRepository =
        await this.getConversationRepository(workspaceId);
      const messageRepository = await this.getMessageRepository(workspaceId);

      await this.ensureConversation(conversationRepository, pair, actor);

      const replySnapshot = isDefined(replyToMessageId)
        ? await this.buildReplySnapshot(
            messageRepository,
            pair,
            replyToMessageId,
          )
        : null;

      const now = new Date();
      const [inserted] = (
        await messageRepository.insert({
          name: buildPreview(text, PRECATUR_DIRECT_NAME_MAX_LENGTH),
          conversaDiretaId: pair.conversationId,
          autorId: workspaceMemberId.toLowerCase(),
          body: text,
          respondeTrecho: replySnapshot,
          createdBy: actor,
          updatedBy: actor,
        })
      ).identifiers as { id: string }[];

      await conversationRepository.update(
        { id: pair.conversationId },
        {
          ultimaMensagemEm: now.toISOString(),
          ultimaMensagemTexto: buildPreview(
            text,
            PRECATUR_DIRECT_PREVIEW_MAX_LENGTH,
          ),
          ultimaMensagemAutorId: workspaceMemberId.toLowerCase(),
          // Quem escreve leu a conversa até aqui
          [pair.ownSide === 'A' ? 'lidoAteA' : 'lidoAteB']: now.toISOString(),
          updatedBy: actor,
        },
      );

      return {
        id: inserted.id,
        authorId: workspaceMemberId.toLowerCase(),
        authorName: getPrecaturMemberFullName(author) ?? 'Alguém',
        body: text,
        replySnapshot,
        createdAt: now,
      };
    });
  }

  async markAsRead({
    workspaceId,
    workspaceMemberId,
    otherMemberId,
  }: {
    workspaceId: string;
    workspaceMemberId: string;
    otherMemberId: string;
  }): Promise<boolean> {
    const pair = getPrecaturDirectPair(workspaceMemberId, otherMemberId);

    return this.inSystemContext(workspaceId, async () => {
      const conversationRepository =
        await this.getConversationRepository(workspaceId);
      const conversation = await conversationRepository.findOne({
        where: { id: pair.conversationId },
      });

      if (!isDefined(conversation)) {
        return false;
      }

      await conversationRepository.update(
        { id: pair.conversationId },
        {
          [pair.ownSide === 'A' ? 'lidoAteA' : 'lidoAteB']:
            new Date().toISOString(),
        },
      );

      return true;
    });
  }

  // A conversa do par nasce na primeira mensagem. Id fixo do par: se as duas
  // pessoas escreverem ao mesmo tempo, a segunda gravação só encontra a
  // conversa já criada.
  private async ensureConversation(
    conversationRepository: Awaited<
      ReturnType<PrecaturDirectChatService['getConversationRepository']>
    >,
    pair: PrecaturDirectPair,
    actor: ReturnType<typeof buildPrecaturActor>,
  ) {
    const existing = await conversationRepository.findOne({
      where: { id: pair.conversationId },
    });

    if (isDefined(existing)) {
      return;
    }

    try {
      await conversationRepository.insert({
        id: pair.conversationId,
        name: 'Conversa direta',
        membroAId: pair.memberAId,
        membroBId: pair.memberBId,
        createdBy: actor,
        updatedBy: actor,
      });
    } catch (error) {
      const createdMeanwhile = await conversationRepository.findOne({
        where: { id: pair.conversationId },
      });

      if (!isDefined(createdMeanwhile)) {
        throw error;
      }
    }
  }

  // Só se responde a uma mensagem da mesma conversa; o trecho vem do servidor
  private async buildReplySnapshot(
    messageRepository: Awaited<
      ReturnType<PrecaturDirectChatService['getMessageRepository']>
    >,
    pair: PrecaturDirectPair,
    replyToMessageId: string,
  ) {
    const original = await messageRepository.findOne({
      where: { id: replyToMessageId, conversaDiretaId: pair.conversationId },
    });

    if (!isDefined(original)) {
      return throwInvalid(
        'Original direct message not found',
        msg`A mensagem original não foi encontrada.`,
      );
    }

    return buildPrecaturChatReplySnapshot({
      id: original.id,
      body: original.body,
      attachmentIds: original.attachmentIds ?? [],
      createdAt: original.createdAt,
      createdBy: original.createdBy,
    }) as unknown as Record<string, unknown>;
  }

  private getConversationRepository(workspaceId: string) {
    return this.globalWorkspaceOrmManager.getRepository<ConversationRecord>(
      workspaceId,
      PRECATUR_DIRECT_CONVERSATION_OBJECT_NAME,
      { shouldBypassPermissionChecks: true },
    );
  }

  private getMessageRepository(workspaceId: string) {
    return this.globalWorkspaceOrmManager.getRepository<DirectMessageRecord>(
      workspaceId,
      PRECATUR_DIRECT_MESSAGE_OBJECT_NAME,
      { shouldBypassPermissionChecks: true },
    );
  }

  private logFailure(context: string, workspaceId: string, error: unknown) {
    const message = `${context} no workspace ${workspaceId}: ${error instanceof Error ? error.message : String(error)}`;

    if (isMissingObjectError(error)) {
      this.logger.debug(message);
    } else {
      this.logger.warn(message);
    }
  }

  private inSystemContext<T>(workspaceId: string, callback: () => Promise<T>) {
    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      callback,
      buildSystemAuthContext(workspaceId),
    );
  }
}

const toMessageDTO = (
  message: DirectMessageRecord,
): PrecaturDirectMessageDTO => ({
  id: message.id,
  authorId: message.autorId,
  authorName: message.createdBy?.name?.trim() || 'Alguém',
  body: message.body ?? '',
  replySnapshot:
    (message.respondeTrecho as Record<string, unknown> | null) ?? null,
  createdAt: new Date(message.createdAt),
});
