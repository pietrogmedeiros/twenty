import { Module } from '@nestjs/common';

import { WorkspaceManyOrAllFlatEntityMapsCacheModule } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.module';
import { PrecaturDealSummaryListener } from 'src/modules/precatur-deal-summary/listeners/precatur-deal-summary.listener';
import { PrecaturDealSummaryCreateManyPreQueryHook } from 'src/modules/precatur-deal-summary/query-hooks/precatur-deal-summary.create-many.pre-query-hook';
import { PrecaturDealSummaryCreateOnePreQueryHook } from 'src/modules/precatur-deal-summary/query-hooks/precatur-deal-summary.create-one.pre-query-hook';
import { PrecaturDealSummaryUpdateManyPreQueryHook } from 'src/modules/precatur-deal-summary/query-hooks/precatur-deal-summary.update-many.pre-query-hook';
import { PrecaturDealSummaryUpdateOnePreQueryHook } from 'src/modules/precatur-deal-summary/query-hooks/precatur-deal-summary.update-one.pre-query-hook';
import { PrecaturDealSummaryService } from 'src/modules/precatur-deal-summary/services/precatur-deal-summary.service';
import { PrecaturMigrationModeModule } from 'src/modules/precatur-migration-mode/precatur-migration-mode.module';

// Precatur: "Resumo" da Negociação — campos da Análise Jurídica espelhados no
// negócio (só leitura; o sistema recopia quando a análise muda). Registrado
// no WorkspaceQueryHookModule, como o Jurídico: vale no servidor e no worker.
@Module({
  imports: [
    PrecaturMigrationModeModule,
    WorkspaceManyOrAllFlatEntityMapsCacheModule,
  ],
  providers: [
    PrecaturDealSummaryService,
    PrecaturDealSummaryListener,
    PrecaturDealSummaryCreateOnePreQueryHook,
    PrecaturDealSummaryCreateManyPreQueryHook,
    PrecaturDealSummaryUpdateOnePreQueryHook,
    PrecaturDealSummaryUpdateManyPreQueryHook,
  ],
})
export class PrecaturDealSummaryModule {}
