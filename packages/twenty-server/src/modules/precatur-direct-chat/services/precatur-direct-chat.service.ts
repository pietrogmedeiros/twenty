import { Injectable, Logger } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';
import { MoreThan, Not } from 'typeorm';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { ThrottlerService } from 'src/engine/core-modules/throttler/throttler.service';
import { TwentyConfigService } from 'src/engine/core-modules/twenty-config/twenty-config.service';
import { WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import {
  buildPrecaturActor,
  getPrecaturMemberFullName,
  type PrecaturActorMember,
} from 'src/modules/precatur-actor/utils/build-precatur-actor.util';
import {
  PRECATUR_CHAT_REACTION_LIMIT,
  PRECATUR_CHAT_REACTION_WINDOW_IN_MS,
  PRECATUR_CHAT_REACTIONS_FIELD_NAME,
  type PrecaturChatReactions,
} from 'src/modules/precatur-chat/constants/precatur-chat-reactions.constant';
import { buildPrecaturChatReplySnapshot } from 'src/modules/precatur-chat/utils/build-precatur-chat-reply-forward.util';
import { getPrecaturObjectMetadataContext } from 'src/modules/precatur-chat/utils/get-precatur-object-metadata-context.util';
import { togglePrecaturChatReactionAtomically } from 'src/modules/precatur-chat/utils/toggle-precatur-chat-reaction-atomically.util';
import {
  isPrecaturChatReactionEmoji,
  normalizePrecaturChatReactions,
} from 'src/modules/precatur-chat/utils/toggle-precatur-chat-reaction.util';
import {
  PRECATUR_DIRECT_CONVERSATION_OBJECT_NAME,
  PRECATUR_DIRECT_CONVERSATIONS_LIMIT,
  PRECATUR_DIRECT_MESSAGE_MAX_LENGTH,
  PRECATUR_DIRECT_MESSAGE_OBJECT_NAME,
  PRECATUR_DIRECT_MESSAGES_LIMIT,
  PRECATUR_DIRECT_PREVIEW_MAX_LENGTH,
  PRECATUR_DIRECT_SEND_LIMIT,
  PRECATUR_DIRECT_SEND_WINDOW_IN_MS,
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
  createdAt?: Date | string;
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
  // Ausente enquanto o criar-chat.mjs não criou o campo
  reacoes?: unknown;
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
    private readonly twentyConfigService: TwentyConfigService,
    private readonly throttlerService: ThrottlerService,
    private readonly flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
  ) {}

  private getPair(ownMemberId: string, otherMemberId: string) {
    return getPrecaturDirectPair(
      ownMemberId,
      otherMemberId,
      this.twentyConfigService.get('APP_SECRET'),
    );
  }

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
        const listedOtherMemberIds = new Set<string>();

        for (const conversation of conversations) {
          // Conversa criada sem nenhuma mensagem enviada não aparece
          if (!isDefined(conversation.ultimaMensagemEm)) {
            continue;
          }

          const isOwnSideA = conversation.membroAId === own;
          const otherMemberId = isOwnSideA
            ? conversation.membroBId
            : conversation.membroAId;

          // Uma linha por pessoa (a mais recente)
          if (
            !isDefined(otherMemberId) ||
            listedOtherMemberIds.has(otherMemberId)
          ) {
            continue;
          }

          listedOtherMemberIds.add(otherMemberId);

          const ownLastReadAt = toDate(
            isOwnSideA ? conversation.lidoAteA : conversation.lidoAteB,
          );
          const lastMessageAt = toDate(conversation.ultimaMensagemEm);

          // Conta sempre pelas mensagens (o resumo da conversa pode ficar fora
          // de ordem quando as duas pessoas enviam ao mesmo tempo)
          const unreadCount = await messageRepository.count({
            where: {
              conversaDiretaId: conversation.id,
              autorId: Not(own),
              ...(isDefined(ownLastReadAt)
                ? { createdAt: MoreThan(ownLastReadAt) }
                : {}),
            },
          });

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
    const pair = this.getPair(workspaceMemberId, otherMemberId);

    try {
      const reactionsEnabled = await this.hasReactionsField(workspaceId);

      return await this.inSystemContext(workspaceId, async () => {
        const conversation = await this.findPairConversation(
          await this.getConversationRepository(workspaceId),
          pair,
        );

        if (!isDefined(conversation)) {
          return {
            enabled: true,
            reactionsEnabled,
            conversationId: null,
            otherLastReadAt: null,
            messages: [],
          };
        }

        const messages = await (
          await this.getMessageRepository(workspaceId)
        ).find({
          where: { conversaDiretaId: conversation.id },
          order: { createdAt: 'DESC' },
          take: PRECATUR_DIRECT_MESSAGES_LIMIT,
        });

        return {
          enabled: true,
          reactionsEnabled,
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
        reactionsEnabled: false,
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

    // Limite de envio por pessoa (ninguém enche a caixa de outra pessoa)
    await this.throttlerService.tokenBucketThrottleOrThrow(
      `precatur-direct-send:${workspaceId}:${workspaceMemberId.toLowerCase()}`,
      1,
      PRECATUR_DIRECT_SEND_LIMIT,
      PRECATUR_DIRECT_SEND_WINDOW_IN_MS,
    );

    const pair = this.getPair(workspaceMemberId, otherMemberId);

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

      const conversationId = await this.ensureConversation(
        conversationRepository,
        pair,
        actor,
      );

      const replySnapshot = isDefined(replyToMessageId)
        ? await this.buildReplySnapshot(
            messageRepository,
            conversationId,
            replyToMessageId,
          )
        : null;

      const [inserted] = (
        await messageRepository.insert({
          // Nome fixo: o identificador do registro não carrega o texto
          name: 'Mensagem direta',
          conversaDiretaId: conversationId,
          autorId: workspaceMemberId.toLowerCase(),
          body: text,
          respondeTrecho: replySnapshot,
          createdBy: actor,
          updatedBy: actor,
        })
      ).identifiers as { id: string }[];

      // Hora gravada pelo banco: a mesma régua do "lido até" e das não lidas
      const saved = await messageRepository.findOne({
        where: { id: inserted.id },
      });
      const sentAt = new Date(saved?.createdAt ?? Date.now());

      await conversationRepository.update(
        { id: conversationId },
        {
          ultimaMensagemEm: sentAt.toISOString(),
          ultimaMensagemTexto: buildPreview(
            text,
            PRECATUR_DIRECT_PREVIEW_MAX_LENGTH,
          ),
          ultimaMensagemAutorId: workspaceMemberId.toLowerCase(),
          // Quem escreve leu a conversa até aqui
          [pair.ownSide === 'A' ? 'lidoAteA' : 'lidoAteB']:
            sentAt.toISOString(),
          updatedBy: actor,
        },
      );

      return {
        id: inserted.id,
        authorId: workspaceMemberId.toLowerCase(),
        authorName: getPrecaturMemberFullName(author) ?? 'Alguém',
        body: text,
        replySnapshot,
        reactions: null,
        createdAt: sentAt,
      };
    });
  }

  // Reagir a uma mensagem da conversa do par (só as duas pessoas chegam à
  // conversa: o par sai de quem está logado). Liga/desliga a reação.
  async toggleReaction({
    workspaceId,
    workspaceMemberId,
    otherMemberId,
    messageId,
    emoji,
  }: {
    workspaceId: string;
    workspaceMemberId: string;
    otherMemberId: string;
    messageId: string;
    emoji: string;
  }): Promise<PrecaturChatReactions> {
    if (!isPrecaturChatReactionEmoji(emoji)) {
      throwInvalid(
        'Direct reaction emoji not allowed',
        msg`Esta reação não está disponível.`,
      );
    }

    const metadataContext = await getPrecaturObjectMetadataContext(
      this.flatEntityMapsCacheService,
      workspaceId,
      PRECATUR_DIRECT_MESSAGE_OBJECT_NAME,
    );

    if (
      !isDefined(metadataContext) ||
      !metadataContext.fieldNames.has(PRECATUR_CHAT_REACTIONS_FIELD_NAME)
    ) {
      throwInvalid(
        'Direct reactions field not found in workspace',
        msg`As reações ainda não foram ativadas neste CRM.`,
      );
    }

    // Limite por pessoa, o mesmo do chat por registro
    await this.throttlerService.tokenBucketThrottleOrThrow(
      `precatur-direct-reaction:${workspaceId}:${workspaceMemberId.toLowerCase()}`,
      1,
      PRECATUR_CHAT_REACTION_LIMIT,
      PRECATUR_CHAT_REACTION_WINDOW_IN_MS,
    );

    const pair = this.getPair(workspaceMemberId, otherMemberId);

    return this.inSystemContext(workspaceId, async () => {
      const conversation = await this.findPairConversation(
        await this.getConversationRepository(workspaceId),
        pair,
      );

      // Conversa direta não sai em tempo real (a outra pessoa vê na próxima
      // atualização automática): não há evento a emitir
      const reactions =
        isDefined(conversation) && isDefined(metadataContext)
          ? await togglePrecaturChatReactionAtomically({
              globalWorkspaceOrmManager: this.globalWorkspaceOrmManager,
              workspaceId,
              flatObjectMetadata: metadataContext.flatObjectMetadata,
              messageId,
              emoji,
              workspaceMemberId,
              conversation: {
                columnName: 'conversaDiretaId',
                id: conversation.id,
              },
            })
          : null;

      if (!isDefined(reactions)) {
        return throwInvalid(
          'Direct message not found for reaction',
          msg`A mensagem não foi encontrada.`,
        );
      }

      return reactions;
    });
  }

  private async hasReactionsField(workspaceId: string): Promise<boolean> {
    return (
      (
        await getPrecaturObjectMetadataContext(
          this.flatEntityMapsCacheService,
          workspaceId,
          PRECATUR_DIRECT_MESSAGE_OBJECT_NAME,
        )
      )?.fieldNames.has(PRECATUR_CHAT_REACTIONS_FIELD_NAME) === true
    );
  }

  // Lido até a última mensagem que a pessoa viu (não até "agora": uma
  // mensagem que chegou depois da última atualização da tela fica não lida)
  async markAsRead({
    workspaceId,
    workspaceMemberId,
    otherMemberId,
    upTo,
  }: {
    workspaceId: string;
    workspaceMemberId: string;
    otherMemberId: string;
    upTo: Date;
  }): Promise<boolean> {
    const pair = this.getPair(workspaceMemberId, otherMemberId);

    return this.inSystemContext(workspaceId, async () => {
      const conversationRepository =
        await this.getConversationRepository(workspaceId);
      const conversation = await this.findPairConversation(
        conversationRepository,
        pair,
      );

      if (!isDefined(conversation)) {
        return false;
      }

      const readFieldName = pair.ownSide === 'A' ? 'lidoAteA' : 'lidoAteB';
      const currentReadAt = toDate(conversation[readFieldName]);
      // O banco guarda a hora da mensagem em microssegundos e a tela manda em
      // milissegundos: arredonda para cima, senão a última mensagem vista
      // continua "não lida" por uma fração de milissegundo
      const readUpTo = new Date(upTo.getTime() + 1);

      // Só avança (abrir uma aba antiga não "desmarca" o que já foi lido)
      if (isDefined(currentReadAt) && currentReadAt >= readUpTo) {
        return true;
      }

      await conversationRepository.update(
        { id: conversation.id },
        { [readFieldName]: readUpTo.toISOString() },
      );

      return true;
    });
  }

  // A conversa é achada pelas duas pessoas (não só pelo id calculado): se o
  // segredo do servidor mudar, as conversas antigas continuam valendo
  private async findPairConversation(
    conversationRepository: Awaited<
      ReturnType<PrecaturDirectChatService['getConversationRepository']>
    >,
    pair: PrecaturDirectPair,
  ): Promise<ConversationRecord | null> {
    const [conversation] = await conversationRepository.find({
      where: { membroAId: pair.memberAId, membroBId: pair.memberBId },
      order: { createdAt: 'ASC' },
      take: 1,
    });

    return conversation ?? null;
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
  ): Promise<string> {
    const existing = await this.findPairConversation(
      conversationRepository,
      pair,
    );

    if (isDefined(existing)) {
      return existing.id;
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
      const createdMeanwhile = await this.findPairConversation(
        conversationRepository,
        pair,
      );

      if (!isDefined(createdMeanwhile)) {
        throw error;
      }

      return createdMeanwhile.id;
    }

    return pair.conversationId;
  }

  // Só se responde a uma mensagem da mesma conversa; o trecho vem do servidor
  private async buildReplySnapshot(
    messageRepository: Awaited<
      ReturnType<PrecaturDirectChatService['getMessageRepository']>
    >,
    conversationId: string,
    replyToMessageId: string,
  ) {
    const original = await messageRepository.findOne({
      where: { id: replyToMessageId, conversaDiretaId: conversationId },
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
  reactions: normalizePrecaturChatReactions(message.reacoes),
  createdAt: new Date(message.createdAt),
});
