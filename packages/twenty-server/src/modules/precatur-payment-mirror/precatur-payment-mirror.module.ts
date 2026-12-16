import { Module } from '@nestjs/common';

import { WorkspaceManyOrAllFlatEntityMapsCacheModule } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.module';
import { PrecaturMigrationModeModule } from 'src/modules/precatur-migration-mode/precatur-migration-mode.module';
import { PrecaturPaymentMirrorDealUpdateManyPreQueryHook } from 'src/modules/precatur-payment-mirror/query-hooks/precatur-payment-mirror.deal-update-many.pre-query-hook';
import { PrecaturPaymentMirrorDealUpdateOnePreQueryHook } from 'src/modules/precatur-payment-mirror/query-hooks/precatur-payment-mirror.deal-update-one.pre-query-hook';
import { PrecaturPaymentMirrorListener } from 'src/modules/precatur-payment-mirror/listeners/precatur-payment-mirror.listener';
import { PrecaturPaymentMirrorCreateManyPreQueryHook } from 'src/modules/precatur-payment-mirror/query-hooks/precatur-payment-mirror.create-many.pre-query-hook';
import { PrecaturPaymentMirrorCreateOnePreQueryHook } from 'src/modules/precatur-payment-mirror/query-hooks/precatur-payment-mirror.create-one.pre-query-hook';
import { PrecaturPaymentMirrorUpdateManyPreQueryHook } from 'src/modules/precatur-payment-mirror/query-hooks/precatur-payment-mirror.update-many.pre-query-hook';
import { PrecaturPaymentMirrorUpdateOnePreQueryHook } from 'src/modules/precatur-payment-mirror/query-hooks/precatur-payment-mirror.update-one.pre-query-hook';
import { PrecaturPaymentMirrorGateService } from 'src/modules/precatur-payment-mirror/services/precatur-payment-mirror-gate.service';
import { PrecaturPaymentMirrorService } from 'src/modules/precatur-payment-mirror/services/precatur-payment-mirror.service';

// Precatur: card do Pagamento ao cedente com os dados do negócio — campos da
// Negociação espelhados no pagamento (só leitura; o sistema recopia quando o
// negócio muda). Registrado no WorkspaceQueryHookModule, como o Resumo da
// Negociação: vale no servidor e no worker. Depois de pago, os valores
// congelam no pagamento e travam no negócio (a correção volta do pagamento).
@Module({
  imports: [
    PrecaturMigrationModeModule,
    WorkspaceManyOrAllFlatEntityMapsCacheModule,
  ],
  providers: [
    PrecaturPaymentMirrorService,
    PrecaturPaymentMirrorGateService,
    PrecaturPaymentMirrorListener,
    PrecaturPaymentMirrorCreateOnePreQueryHook,
    PrecaturPaymentMirrorCreateManyPreQueryHook,
    PrecaturPaymentMirrorUpdateOnePreQueryHook,
    PrecaturPaymentMirrorUpdateManyPreQueryHook,
    PrecaturPaymentMirrorDealUpdateOnePreQueryHook,
    PrecaturPaymentMirrorDealUpdateManyPreQueryHook,
  ],
})
export class PrecaturPaymentMirrorModule {}
