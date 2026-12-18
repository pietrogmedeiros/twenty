import { Injectable } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PermissionsException } from 'src/engine/metadata-modules/permissions/permissions.exception';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { getWorkspaceContext } from 'src/engine/twenty-orm/storage/orm-workspace-context.storage';
import { resolveRolePermissionConfig } from 'src/engine/twenty-orm/utils/resolve-role-permission-config.util';
import { PRECATUR_STAGE_RULE_OBJECT_NAME } from 'src/modules/precatur-stage-rules/constants/precatur-stage-rule-object-name.constant';
import { PrecaturStageRuleValidatorService } from 'src/modules/precatur-stage-rules/services/precatur-stage-rule-validator.service';
import { type PrecaturStageMoveCheck } from 'src/modules/precatur-stage-rules/types/precatur-stage-move-check.type';

// Precatur: o pop-up "falta preencher" da mudança de etapa pergunta aqui o
// que falta, com a mesma conta da validação. Só responde para quem consegue
// LER o registro com as permissões da própria função; devolve nomes e
// rótulos de campos e documentos, nunca valores.
@Injectable()
export class PrecaturStageMoveCheckService {
  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
    private readonly precaturStageRuleValidatorService: PrecaturStageRuleValidatorService,
  ) {}

  async check({
    authContext,
    objectNameSingular,
    recordId,
    stageFieldName,
    stageValue,
  }: {
    authContext: WorkspaceAuthContext;
    objectNameSingular: string;
    recordId: string;
    stageFieldName: string;
    stageValue: string;
  }): Promise<PrecaturStageMoveCheck | null> {
    if (
      objectNameSingular === PRECATUR_STAGE_RULE_OBJECT_NAME ||
      !(await this.canReadRecord(authContext, objectNameSingular, recordId))
    ) {
      throw new CommonQueryRunnerException(
        'Record not found for stage move check',
        CommonQueryRunnerExceptionCode.RECORD_NOT_FOUND,
        { userFriendlyMessage: msg`Registro não encontrado.` },
      );
    }

    return this.precaturStageRuleValidatorService.checkStageMove({
      authContext,
      objectName: objectNameSingular,
      recordId,
      stageFieldName,
      stageValue,
    });
  }

  // A mesma leitura que a tela faria: função da pessoa (e as regras por
  // linha, quando houver). Objeto inexistente ou registro na lixeira: não.
  private async canReadRecord(
    authContext: WorkspaceAuthContext,
    objectNameSingular: string,
    recordId: string,
  ): Promise<boolean> {
    return this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const workspaceContext = getWorkspaceContext();
        const rolePermissionConfig = resolveRolePermissionConfig({
          authContext: workspaceContext.authContext,
          userWorkspaceRoleMap: workspaceContext.userWorkspaceRoleMap,
          apiKeyRoleMap: workspaceContext.apiKeyRoleMap,
        });

        if (!isDefined(rolePermissionConfig)) {
          return false;
        }

        try {
          const repository =
            await this.globalWorkspaceOrmManager.getRepository<{
              id: string;
            }>(
              authContext.workspace.id,
              objectNameSingular,
              rolePermissionConfig,
            );

          return isDefined(
            await repository.findOne({
              where: { id: recordId },
              select: { id: true },
            }),
          );
        } catch (error) {
          if (error instanceof PermissionsException) {
            return false;
          }

          throw error;
        }
      },
      authContext,
    );
  }
}
