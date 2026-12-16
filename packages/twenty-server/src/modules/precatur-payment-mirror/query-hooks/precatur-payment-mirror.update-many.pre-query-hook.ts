import { type WorkspacePreQueryHookInstance } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/interfaces/workspace-query-hook.interface';
import { type UpdateManyResolverArgs } from 'src/engine/api/graphql/workspace-resolver-builder/interfaces/workspace-resolvers-builder.interface';

import { WorkspaceQueryHook } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/decorators/workspace-query-hook.decorator';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';
import { PrecaturPaymentMirrorGateService } from 'src/modules/precatur-payment-mirror/services/precatur-payment-mirror-gate.service';
import { getRecordIdsFromFilter } from 'src/modules/precatur-stage-rules/utils/get-record-ids-from-filter.util';

@WorkspaceQueryHook(`pagamento.updateMany`)
export class PrecaturPaymentMirrorUpdateManyPreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturPaymentMirrorGateService: PrecaturPaymentMirrorGateService,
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
      await this.precaturPaymentMirrorGateService.validateUpdate(
        authContext,
        getRecordIdsFromFilter(payload.filter),
        payload.data,
      );
    }

    return payload;
  }
}
