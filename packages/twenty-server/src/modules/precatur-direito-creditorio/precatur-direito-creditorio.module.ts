import { Module } from '@nestjs/common';

import { WorkspaceManyOrAllFlatEntityMapsCacheModule } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.module';
import { PrecaturChatModule } from 'src/modules/precatur-chat/precatur-chat.module';
import { PrecaturDireitoCreditorioListener } from 'src/modules/precatur-direito-creditorio/listeners/precatur-direito-creditorio.listener';
import { PrecaturDireitoCreditorioUpdateManyPreQueryHook } from 'src/modules/precatur-direito-creditorio/query-hooks/precatur-direito-creditorio.update-many.pre-query-hook';
import { PrecaturDireitoCreditorioUpdateOnePreQueryHook } from 'src/modules/precatur-direito-creditorio/query-hooks/precatur-direito-creditorio.update-one.pre-query-hook';
import { PrecaturDireitoCreditorioGateService } from 'src/modules/precatur-direito-creditorio/services/precatur-direito-creditorio-gate.service';
import { PrecaturDireitoCreditorioService } from 'src/modules/precatur-direito-creditorio/services/precatur-direito-creditorio.service';
import { PrecaturMigrationModeModule } from 'src/modules/precatur-migration-mode/precatur-migration-mode.module';
import { PrecaturStageRulesModule } from 'src/modules/precatur-stage-rules/precatur-stage-rules.module';

// Precatur: workflow Direito creditório (crédito que ainda não virou precatório);
// a análise só entra nessa etapa se o precatório ainda não tem número
@Module({
  imports: [
    PrecaturMigrationModeModule,
    PrecaturChatModule,
    PrecaturStageRulesModule,
    WorkspaceManyOrAllFlatEntityMapsCacheModule,
  ],
  providers: [
    PrecaturDireitoCreditorioService,
    PrecaturDireitoCreditorioGateService,
    PrecaturDireitoCreditorioListener,
    PrecaturDireitoCreditorioUpdateOnePreQueryHook,
    PrecaturDireitoCreditorioUpdateManyPreQueryHook,
  ],
})
export class PrecaturDireitoCreditorioModule {}
