import { Field, Int, ObjectType } from '@nestjs/graphql';

import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';

@ObjectType('PrecaturNotification')
export class PrecaturNotificationDTO {
  @Field(() => UUIDScalarType)
  id: string;

  @Field(() => String, { nullable: true })
  titulo: string | null;

  @Field(() => String, { nullable: true })
  tipo: string | null;

  @Field(() => String, { nullable: true })
  texto: string | null;

  @Field(() => String, { nullable: true })
  caminho: string | null;

  @Field(() => String, { nullable: true })
  autorNome: string | null;

  @Field(() => Date, { nullable: true })
  lidaEm: Date | null;

  @Field(() => Date)
  createdAt: Date;
}

@ObjectType('PrecaturNotifications')
export class PrecaturNotificationsDTO {
  // Falso quando o workspace não tem o sino (criar-chat.mjs não rodou)
  @Field(() => Boolean)
  enabled: boolean;

  @Field(() => Int)
  unreadCount: number;

  @Field(() => [PrecaturNotificationDTO])
  items: PrecaturNotificationDTO[];
}
