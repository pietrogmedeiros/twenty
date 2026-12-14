import { Module } from '@nestjs/common';

import { PrecaturChatModule } from 'src/modules/precatur-chat/precatur-chat.module';
import { PrecaturCommercialPendingListener } from 'src/modules/precatur-commercial-pending/listeners/precatur-commercial-pending.listener';
import { PrecaturCommercialPendingService } from 'src/modules/precatur-commercial-pending/services/precatur-commercial-pending.service';
import { PrecaturMigrationModeModule } from 'src/modules/precatur-migration-mode/precatur-migration-mode.module';

// Precatur: tag "Pendência comercial" (jurídico marca na análise; o closer é
// avisado no bate-papo do negócio). O espelho da tag no negócio fica em
// precatur-deal-summary.
@Module({
  imports: [PrecaturMigrationModeModule, PrecaturChatModule],
  providers: [
    PrecaturCommercialPendingService,
    PrecaturCommercialPendingListener,
  ],
})
export class PrecaturCommercialPendingModule {}
