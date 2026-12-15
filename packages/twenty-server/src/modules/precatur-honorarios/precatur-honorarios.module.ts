import { Module } from '@nestjs/common';

import { PrecaturHonorariosDealCreateManyPreQueryHook } from 'src/modules/precatur-honorarios/query-hooks/precatur-honorarios-deal.create-many.pre-query-hook';
import { PrecaturHonorariosDealCreateOnePreQueryHook } from 'src/modules/precatur-honorarios/query-hooks/precatur-honorarios-deal.create-one.pre-query-hook';
import { PrecaturHonorariosDealUpdateManyPreQueryHook } from 'src/modules/precatur-honorarios/query-hooks/precatur-honorarios-deal.update-many.pre-query-hook';
import { PrecaturHonorariosDealUpdateOnePreQueryHook } from 'src/modules/precatur-honorarios/query-hooks/precatur-honorarios-deal.update-one.pre-query-hook';
import { PrecaturHonorariosCreateManyPreQueryHook } from 'src/modules/precatur-honorarios/query-hooks/precatur-honorarios.create-many.pre-query-hook';
import { PrecaturHonorariosCreateOnePreQueryHook } from 'src/modules/precatur-honorarios/query-hooks/precatur-honorarios.create-one.pre-query-hook';
import { PrecaturHonorariosUpdateManyPreQueryHook } from 'src/modules/precatur-honorarios/query-hooks/precatur-honorarios.update-many.pre-query-hook';
import { PrecaturHonorariosUpdateOnePreQueryHook } from 'src/modules/precatur-honorarios/query-hooks/precatur-honorarios.update-one.pre-query-hook';
import { PrecaturMigrationModeModule } from 'src/modules/precatur-migration-mode/precatur-migration-mode.module';

// Precatur: "Honorários contratuais (R$)" da Análise jurídica é preenchido
// pela pré-análise (chave de API) ou digitado por pessoas; workflows e agentes
// não gravam o valor. O mesmo vale para a cópia no Negócio (mão dupla, ver
// precatur-shared-fields). Registrado no WorkspaceQueryHookModule (vale no
// servidor e no worker).
@Module({
  imports: [PrecaturMigrationModeModule],
  providers: [
    PrecaturHonorariosCreateOnePreQueryHook,
    PrecaturHonorariosCreateManyPreQueryHook,
    PrecaturHonorariosUpdateOnePreQueryHook,
    PrecaturHonorariosUpdateManyPreQueryHook,
    PrecaturHonorariosDealCreateOnePreQueryHook,
    PrecaturHonorariosDealCreateManyPreQueryHook,
    PrecaturHonorariosDealUpdateOnePreQueryHook,
    PrecaturHonorariosDealUpdateManyPreQueryHook,
  ],
})
export class PrecaturHonorariosModule {}
