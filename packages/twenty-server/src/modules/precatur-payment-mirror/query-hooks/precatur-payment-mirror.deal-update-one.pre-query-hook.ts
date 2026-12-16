import { isDefined } from 'twenty-shared/utils';

import { type WorkspacePreQueryHookInstance } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/interfaces/workspace-query-hook.interface';
import { type UpdateOneResolverArgs } from 'src/engine/api/graphql/workspace-resolver-builder/interfaces/workspace-resolvers-builder.interface';

import { WorkspaceQueryHook } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/decorators/workspace-query-hook.decorator';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';
import { PrecaturPaymentMirrorGateService } from 'src/modules/precatur-payment-mirror/services/precatur-payment-mirror-gate.service';

// Negócio com pagamento ao cedente pago: Valor Cedente, Valor Desembolso e
// Dados Bancários travados (a correção é no pagamento)
@WorkspaceQueryHook(`negociacao.updateOne`)
export class PrecaturPaymentMirrorDealUpdateOnePreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturPaymentMirrorGateService: PrecaturPaymentMirrorGateService,
  ) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: UpdateOneResolverArgs,
  ): Promise<UpdateOneResolverArgs> {
    if (
      isDefined(payload.data) &&
      !(await this.precaturMigrationModeService.isActive(
        authContext.workspace.id,
      ))
    ) {
      await this.precaturPaymentMirrorGateService.validateDealUpdate(
        authContext,
        [payload.id],
        payload.data,
      );
    }

    return payload;
  }
}
