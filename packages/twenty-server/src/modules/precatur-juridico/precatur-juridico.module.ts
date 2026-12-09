import { Module } from '@nestjs/common';

import { WorkspaceManyOrAllFlatEntityMapsCacheModule } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.module';
import { PrecaturChatModule } from 'src/modules/precatur-chat/precatur-chat.module';
import { PrecaturJuridicoListener } from 'src/modules/precatur-juridico/listeners/precatur-juridico.listener';
import { PrecaturJuridicoCreateManyPreQueryHook } from 'src/modules/precatur-juridico/query-hooks/precatur-juridico.create-many.pre-query-hook';
import { PrecaturJuridicoCreateOnePreQueryHook } from 'src/modules/precatur-juridico/query-hooks/precatur-juridico.create-one.pre-query-hook';
import { PrecaturJuridicoUpdateManyPreQueryHook } from 'src/modules/precatur-juridico/query-hooks/precatur-juridico.update-many.pre-query-hook';
import { PrecaturJuridicoUpdateOnePreQueryHook } from 'src/modules/precatur-juridico/query-hooks/precatur-juridico.update-one.pre-query-hook';
import { PrecaturDocumentsModule } from 'src/modules/precatur-documents/precatur-documents.module';
import { PrecaturJuridicoAcceptanceGateService } from 'src/modules/precatur-juridico/services/precatur-juridico-acceptance-gate.service';
import { PrecaturJuridicoCommercialLossService } from 'src/modules/precatur-juridico/services/precatur-juridico-commercial-loss.service';
import { PrecaturJuridicoBankDataGateService } from 'src/modules/precatur-juridico/services/precatur-juridico-bank-data-gate.service';
import { PrecaturJuridicoPaymentService } from 'src/modules/precatur-juridico/services/precatur-juridico-payment.service';
import { PrecaturJuridicoPostPurchaseService } from 'src/modules/precatur-juridico/services/precatur-juridico-post-purchase.service';
import { PrecaturJuridicoGateService } from 'src/modules/precatur-juridico/services/precatur-juridico-gate.service';
import { PrecaturJuridicoService } from 'src/modules/precatur-juridico/services/precatur-juridico.service';
import { PrecaturMigrationModeModule } from 'src/modules/precatur-migration-mode/precatur-migration-mode.module';

// Precatur: etapa "Jurídico" da Negociação espelhada na Análise Jurídica,
// com o negócio travado até a pré-análise ser finalizada (proposta) e até a
// análise ser aprovada (Fechado); pagamento ao cedente pago abre o
// Acompanhamento Pós-Compra.
@Module({
  imports: [
    PrecaturMigrationModeModule,
    WorkspaceManyOrAllFlatEntityMapsCacheModule,
    PrecaturChatModule,
    PrecaturDocumentsModule,
  ],
  providers: [
    PrecaturJuridicoService,
    PrecaturJuridicoGateService,
    PrecaturJuridicoAcceptanceGateService,
    PrecaturJuridicoBankDataGateService,
    PrecaturJuridicoPostPurchaseService,
    PrecaturJuridicoPaymentService,
    PrecaturJuridicoCommercialLossService,
    PrecaturJuridicoListener,
    PrecaturJuridicoUpdateOnePreQueryHook,
    PrecaturJuridicoUpdateManyPreQueryHook,
    PrecaturJuridicoCreateOnePreQueryHook,
    PrecaturJuridicoCreateManyPreQueryHook,
  ],
})
export class PrecaturJuridicoModule {}
