import { Module } from '@nestjs/common';

import { WorkspaceManyOrAllFlatEntityMapsCacheModule } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.module';
import { PrecaturContactDateListener } from 'src/modules/precatur-contact-date/listeners/precatur-contact-date.listener';
import { PrecaturContactDateService } from 'src/modules/precatur-contact-date/services/precatur-contact-date.service';
import { PrecaturMigrationModeModule } from 'src/modules/precatur-migration-mode/precatur-migration-mode.module';

// Precatur: "Data do contato" preenchida sozinha ao marcar "Contato realizado"
@Module({
  imports: [
    PrecaturMigrationModeModule,
    WorkspaceManyOrAllFlatEntityMapsCacheModule,
  ],
  providers: [PrecaturContactDateService, PrecaturContactDateListener],
})
export class PrecaturContactDateModule {}
