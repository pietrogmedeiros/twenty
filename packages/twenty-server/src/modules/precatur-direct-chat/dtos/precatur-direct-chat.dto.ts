import { Field, Int, ObjectType } from '@nestjs/graphql';

import GraphQLJSON from 'graphql-type-json';

import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';

@ObjectType('PrecaturDirectConversation')
export class PrecaturDirectConversationDTO {
  @Field(() => UUIDScalarType)
  id: string;

  @Field(() => UUIDScalarType)
  otherMemberId: string;

  @Field(() => Date, { nullable: true })
  lastMessageAt: Date | null;

  @Field(() => String, { nullable: true })
  lastMessagePreview: string | null;

  @Field(() => UUIDScalarType, { nullable: true })
  lastMessageAuthorId: string | null;

  @Field(() => Int)
  unreadCount: number;
}

@ObjectType('PrecaturDirectConversations')
export class PrecaturDirectConversationsDTO {
  // Falso quando o workspace não tem a conversa direta instalada
  @Field(() => Boolean)
  enabled: boolean;

  @Field(() => [PrecaturDirectConversationDTO])
  items: PrecaturDirectConversationDTO[];
}

@ObjectType('PrecaturDirectMessage')
export class PrecaturDirectMessageDTO {
  @Field(() => UUIDScalarType)
  id: string;

  @Field(() => UUIDScalarType, { nullable: true })
  authorId: string | null;

  @Field(() => String)
  authorName: string;

  @Field(() => String)
  body: string;

  // Trecho citado (montado pelo servidor a partir da mensagem original)
  @Field(() => GraphQLJSON, { nullable: true })
  replySnapshot: Record<string, unknown> | null;

  @Field(() => Date)
  createdAt: Date;
}

@ObjectType('PrecaturDirectThread')
export class PrecaturDirectThreadDTO {
  @Field(() => Boolean)
  enabled: boolean;

  @Field(() => UUIDScalarType, { nullable: true })
  conversationId: string | null;

  // Até quando a outra pessoa leu (para o "visualizado")
  @Field(() => Date, { nullable: true })
  otherLastReadAt: Date | null;

  @Field(() => [PrecaturDirectMessageDTO])
  messages: PrecaturDirectMessageDTO[];
}
