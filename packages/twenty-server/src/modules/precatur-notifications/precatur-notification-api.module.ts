import { Module } from '@nestjs/common';

import { PrecaturNotificationModule } from 'src/modules/precatur-notifications/precatur-notification.module';
import { PrecaturNotificationResolver } from 'src/modules/precatur-notifications/resolvers/precatur-notification.resolver';

// Precatur: a consulta do sino entra no esquema GraphQL "core" (o que a tela
// usa), por isso este módulo é importado pelo CoreEngineModule
@Module({
  imports: [PrecaturNotificationModule],
  providers: [PrecaturNotificationResolver],
})
export class PrecaturNotificationApiModule {}
