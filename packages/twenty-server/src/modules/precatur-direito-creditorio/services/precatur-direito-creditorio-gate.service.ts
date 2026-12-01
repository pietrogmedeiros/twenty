import { Injectable } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { PRECATUR_DIREITO_CREDITORIO } from 'src/modules/precatur-direito-creditorio/constants/precatur-direito-creditorio.constants';
import {
  PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
  PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
} from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';

type AnalysisRow = {
  id: string;
  status: string | null;
  precatorioId: string | null;
  negociacaoId: string | null;
};

type RecordWithPrecatorioNumber = {
  id: string;
  numeroPrecatorio: string | null;
};

// Precatur: "Direito creditório" é só para crédito que ainda não virou
// precatório. Se o Nº do precatório já está preenchido, no Precatório ligado à
// análise ou na Negociação dela, a análise não pode entrar nessa etapa. O Nº
// Precatório não é exigido para entrar em "Jurídico": crédito sem número segue
// a esteira do jurídico pelo Direito creditório.
@Injectable()
export class PrecaturDireitoCreditorioGateService {
  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
  ) {}

  async validateEntry({
    authContext,
    recordIds,
    data,
  }: {
    authContext: WorkspaceAuthContext;
    recordIds: string[] | null;
    data: Record<string, unknown>;
  }): Promise<void> {
    if (data.status !== PRECATUR_DIREITO_CREDITORIO.analysisStage) {
      return;
    }

    if (!isDefined(recordIds)) {
      throw new CommonQueryRunnerException(
        'Moving to Direito creditório requires explicit record ids',
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Selecione as análises para mudar a etapa.`,
        },
      );
    }

    const workspaceId = authContext.workspace.id;

    await this.globalWorkspaceOrmManager.executeInWorkspaceContext(async () => {
      const analysisRepository =
        await this.globalWorkspaceOrmManager.getRepository<AnalysisRow>(
          workspaceId,
          PRECATUR_JURIDICO_ANALYSIS_OBJECT_NAME,
          { shouldBypassPermissionChecks: true },
        );
      const precatorioRepository =
        await this.globalWorkspaceOrmManager.getRepository<RecordWithPrecatorioNumber>(
          workspaceId,
          'precatorio',
          { shouldBypassPermissionChecks: true },
        );
      const dealRepository =
        await this.globalWorkspaceOrmManager.getRepository<RecordWithPrecatorioNumber>(
          workspaceId,
          PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
          { shouldBypassPermissionChecks: true },
        );

      const analyses = await analysisRepository.find({
        where: { id: In(recordIds) },
      });

      for (const analysis of analyses) {
        if (analysis.status === PRECATUR_DIREITO_CREDITORIO.analysisStage) {
          continue;
        }

        const precatorio = isDefined(analysis.precatorioId)
          ? await precatorioRepository.findOne({
              where: { id: analysis.precatorioId },
            })
          : null;
        const deal = isDefined(analysis.negociacaoId)
          ? await dealRepository.findOne({
              where: { id: analysis.negociacaoId },
            })
          : null;

        const precatorioNumber = [
          precatorio?.numeroPrecatorio,
          deal?.numeroPrecatorio,
        ]
          .map((value) => value?.trim())
          .find((value) => isNonEmptyString(value));

        if (isNonEmptyString(precatorioNumber)) {
          throw new CommonQueryRunnerException(
            `Analysis ${analysis.id} already has a precatório number`,
            CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
            {
              userFriendlyMessage: msg`Não dá para ir para "Direito creditório": já existe Nº de precatório (${precatorioNumber}). Essa etapa é só para crédito que ainda não virou precatório.`,
            },
          );
        }
      }
    }, authContext);
  }
}
