import { Module } from '@nestjs/common';

import { WorkspaceManyOrAllFlatEntityMapsCacheModule } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.module';
import { PrecaturDocumentsModule } from 'src/modules/precatur-documents/precatur-documents.module';
import { PrecaturStageRuleCreateManyPreQueryHook } from 'src/modules/precatur-stage-rules/query-hooks/precatur-stage-rule.create-many.pre-query-hook';
import { PrecaturStageRuleCreateOnePreQueryHook } from 'src/modules/precatur-stage-rules/query-hooks/precatur-stage-rule.create-one.pre-query-hook';
import { PrecaturStageRuleUpdateManyPreQueryHook } from 'src/modules/precatur-stage-rules/query-hooks/precatur-stage-rule.update-many.pre-query-hook';
import { PrecaturStageRuleUpdateOnePreQueryHook } from 'src/modules/precatur-stage-rules/query-hooks/precatur-stage-rule.update-one.pre-query-hook';
import { PrecaturStageRuleValidatorService } from 'src/modules/precatur-stage-rules/services/precatur-stage-rule-validator.service';
import { PrecaturMigrationModeModule } from 'src/modules/precatur-migration-mode/precatur-migration-mode.module';

// Precatur: campos obrigatórios por etapa (regras configuradas pelo front)
@Module({
  imports: [
    PrecaturMigrationModeModule,
    WorkspaceManyOrAllFlatEntityMapsCacheModule,
    PrecaturDocumentsModule,
  ],
  providers: [
    PrecaturStageRuleValidatorService,
    PrecaturStageRuleUpdateOnePreQueryHook,
    PrecaturStageRuleUpdateManyPreQueryHook,
    PrecaturStageRuleCreateOnePreQueryHook,
    PrecaturStageRuleCreateManyPreQueryHook,
  ],
  // Usado pela Due automática do jurídico para conferir a regra antes de mover
  exports: [PrecaturStageRuleValidatorService],
})
export class PrecaturStageRulesModule {}
