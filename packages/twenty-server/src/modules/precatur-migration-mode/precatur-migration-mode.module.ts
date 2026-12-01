import { Module } from '@nestjs/common';

import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

// Precatur: modo migração (ver precatur-migration-mode.constants.ts)
@Module({
  providers: [PrecaturMigrationModeService],
  exports: [PrecaturMigrationModeService],
})
export class PrecaturMigrationModeModule {}
