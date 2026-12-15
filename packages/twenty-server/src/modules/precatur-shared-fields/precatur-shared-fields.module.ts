import { Module } from '@nestjs/common';

import { WorkspaceManyOrAllFlatEntityMapsCacheModule } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.module';
import { PrecaturMigrationModeModule } from 'src/modules/precatur-migration-mode/precatur-migration-mode.module';
import { PrecaturSharedFieldsListener } from 'src/modules/precatur-shared-fields/listeners/precatur-shared-fields.listener';
import { PrecaturSharedFieldsService } from 'src/modules/precatur-shared-fields/services/precatur-shared-fields.service';

// Precatur: campos de mão dupla entre a Negociação e a Análise Jurídica
// (Esfera, Honorários contratuais R$). Registrado no WorkspaceQueryHookModule,
// como o Resumo da Negociação: vale no servidor e no worker.
@Module({
  imports: [
    PrecaturMigrationModeModule,
    WorkspaceManyOrAllFlatEntityMapsCacheModule,
  ],
  providers: [PrecaturSharedFieldsService, PrecaturSharedFieldsListener],
})
export class PrecaturSharedFieldsModule {}
