import { msg } from '@lingui/core/macro';

import { type WorkspacePreQueryHookInstance } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/interfaces/workspace-query-hook.interface';
import { type CreateManyResolverArgs } from 'src/engine/api/graphql/workspace-resolver-builder/interfaces/workspace-resolvers-builder.interface';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { WorkspaceQueryHook } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/decorators/workspace-query-hook.decorator';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PrecaturJuridicoGateService } from 'src/modules/precatur-juridico/services/precatur-juridico-gate.service';
import { PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

// As travas do Jurídico também valem na criação: sem isso, a negociação podia
// nascer já em "Fechado". Upsert gravaria por cima de uma negociação existente
// sem passar pelas travas de update, então fica bloqueado fora do modo migração.
@WorkspaceQueryHook(`negociacao.createMany`)
export class PrecaturJuridicoCreateManyPreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(
    private readonly precaturMigrationModeService: PrecaturMigrationModeService,
    private readonly precaturJuridicoGateService: PrecaturJuridicoGateService,
  ) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: CreateManyResolverArgs,
  ): Promise<CreateManyResolverArgs> {
    if (
      await this.precaturMigrationModeService.isActive(authContext.workspace.id)
    ) {
      return payload;
    }

    if (payload.upsert === true) {
      throw new CommonQueryRunnerException(
        'Upsert is not allowed on negociacao',
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Importar atualizando negociações existentes não é permitido. Crie as novas ou edite pela tela.`,
        },
      );
    }

    await this.precaturJuridicoGateService.validateCreate({
      authContext,
      records: payload.data,
    });

    return payload;
  }
}
