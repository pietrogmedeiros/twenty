import { isDefined } from 'twenty-shared/utils';

import { type WorkspacePreQueryHookInstance } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/interfaces/workspace-query-hook.interface';
import { type UpdateOneResolverArgs } from 'src/engine/api/graphql/workspace-resolver-builder/interfaces/workspace-resolvers-builder.interface';

import { WorkspaceQueryHook } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/decorators/workspace-query-hook.decorator';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PrecaturJuridicoBankDataGateService } from 'src/modules/precatur-juridico/services/precatur-juridico-bank-data-gate.service';
import { PrecaturJuridicoAcceptanceGateService } from 'src/modules/precatur-juridico/services/precatur-juridico-acceptance-gate.service';
import { PrecaturJuridicoGateService } from 'src/modules/precatur-juridico/services/precatur-juridico-gate.service';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

@WorkspaceQueryHook(`negociacao.updateOne`)
export class PrecaturJuridicoUpdateOnePreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturJuridicoGateService: PrecaturJuridicoGateService,
    private readonly precaturJuridicoAcceptanceGateService: PrecaturJuridicoAcceptanceGateService,
    private readonly precaturJuridicoBankDataGateService: PrecaturJuridicoBankDataGateService,
  ) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: UpdateOneResolverArgs,
  ): Promise<UpdateOneResolverArgs> {
    // Modo migração: o script do Bitrix grava registros já na etapa final
    if (
      isDefined(payload.data) &&
      !(await this.precaturMigrationModeService.isActive(
        authContext.workspace.id,
      ))
    ) {
      await this.precaturJuridicoGateService.validateStageChange({
        authContext,
        recordIds: [payload.id],
        data: payload.data,
      });
      await this.precaturJuridicoAcceptanceGateService.validateAcceptance({
        authContext,
        recordIds: [payload.id],
        data: payload.data,
      });
      await this.precaturJuridicoBankDataGateService.validateBankDataChange({
        authContext,
        recordIds: [payload.id],
        data: payload.data,
      });
    }

    return payload;
  }
}
