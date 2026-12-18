import { Module } from '@nestjs/common';

import { PrecaturStageRulesModule } from 'src/modules/precatur-stage-rules/precatur-stage-rules.module';
import { PrecaturStageMoveCheckResolver } from 'src/modules/precatur-stage-rules/resolvers/precatur-stage-move-check.resolver';
import { PrecaturStageMoveCheckService } from 'src/modules/precatur-stage-rules/services/precatur-stage-move-check.service';

// Precatur: a consulta do pop-up entra no esquema GraphQL "core" (o que a
// tela usa), por isso este módulo é importado pelo CoreEngineModule
@Module({
  imports: [PrecaturStageRulesModule],
  providers: [PrecaturStageMoveCheckService, PrecaturStageMoveCheckResolver],
})
export class PrecaturStageMoveCheckApiModule {}
