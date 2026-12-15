import { type WorkspacePreQueryHookInstance } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/interfaces/workspace-query-hook.interface';
import { type UpdateManyResolverArgs } from 'src/engine/api/graphql/workspace-resolver-builder/interfaces/workspace-resolvers-builder.interface';

import { WorkspaceQueryHook } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/decorators/workspace-query-hook.decorator';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { assertPrecaturContractualFeesNotWritten } from 'src/modules/precatur-honorarios/utils/assert-precatur-contractual-fees-not-written.util';
import { PRECATUR_HONORARIOS_FIELDS } from 'src/modules/precatur-honorarios/constants/precatur-honorarios.constants';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

@WorkspaceQueryHook(`negociacao.updateMany`)
export class PrecaturHonorariosDealUpdateManyPreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
  ) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: UpdateManyResolverArgs,
  ): Promise<UpdateManyResolverArgs> {
    if (
      !(await this.precaturMigrationModeService.isActive(
        authContext.workspace.id,
      ))
    ) {
      assertPrecaturContractualFeesNotWritten(
        authContext,
        [payload.data],
        PRECATUR_HONORARIOS_FIELDS.dealFees,
      );
    }

    return payload;
  }
}
