import { isDefined } from 'twenty-shared/utils';

import { type WorkspacePreQueryHookInstance } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/interfaces/workspace-query-hook.interface';
import { type UpdateManyResolverArgs } from 'src/engine/api/graphql/workspace-resolver-builder/interfaces/workspace-resolvers-builder.interface';

import { WorkspaceQueryHook } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/decorators/workspace-query-hook.decorator';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PrecaturDireitoCreditorioGateService } from 'src/modules/precatur-direito-creditorio/services/precatur-direito-creditorio-gate.service';
import { getRecordIdsFromFilter } from 'src/modules/precatur-stage-rules/utils/get-record-ids-from-filter.util';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

@WorkspaceQueryHook(`analiseJuridica.updateMany`)
export class PrecaturDireitoCreditorioUpdateManyPreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturDireitoCreditorioGateService: PrecaturDireitoCreditorioGateService,
  ) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: UpdateManyResolverArgs,
  ): Promise<UpdateManyResolverArgs> {
    // Modo migração: o script do Bitrix grava registros já na etapa final
    if (
      isDefined(payload.data) &&
      !(await this.precaturMigrationModeService.isActive(
        authContext.workspace.id,
      ))
    ) {
      await this.precaturDireitoCreditorioGateService.validateEntry({
        authContext,
        recordIds: getRecordIdsFromFilter(payload.filter),
        data: payload.data,
      });
    }

    return payload;
  }
}
