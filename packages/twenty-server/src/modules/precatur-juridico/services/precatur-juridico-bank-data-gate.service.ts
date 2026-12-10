import { Injectable } from '@nestjs/common';

import { msg } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';
import { In } from 'typeorm';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import {
  PRECATUR_JURIDICO_DEAL_BANK_DATA_FIELD_NAME,
  PRECATUR_JURIDICO_DEAL_CLOSED_STAGE_VALUE,
  PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
} from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';
import { type PrecaturJuridicoDeal } from 'src/modules/precatur-juridico/types/precatur-juridico.types';

const normalizeBankData = (value: unknown) =>
  typeof value === 'string' ? value.trim() : '';

// Precatur: os dados bancários do cedente saem da negociação para o pagamento
// ao cedente, que nasce quando o negócio entra em "Fechado"
// (PrecaturJuridicoPaymentService). A partir do Fechado eles ficam travados na
// negociação: a correção é feita pelo Financeiro direto no pagamento. Evita
// trocar a conta do cedente pouco antes do pagamento. Até o Fechado o campo é
// livre (até 10/12/2026 travava no aceite, o que impedia até o 1º
// preenchimento).
@Injectable()
export class PrecaturJuridicoBankDataGateService {
  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
  ) {}

  async validateBankDataChange({
    authContext,
    recordIds,
    data,
  }: {
    authContext: WorkspaceAuthContext;
    recordIds: string[] | null;
    data: Record<string, unknown>;
  }): Promise<void> {
    if (
      !Object.prototype.hasOwnProperty.call(
        data,
        PRECATUR_JURIDICO_DEAL_BANK_DATA_FIELD_NAME,
      )
    ) {
      return;
    }

    if (!isDefined(recordIds)) {
      throw new CommonQueryRunnerException(
        'Bank data change requires explicit record ids',
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Selecione os negócios para mudar os dados bancários.`,
        },
      );
    }

    const workspaceId = authContext.workspace.id;
    const newBankData = normalizeBankData(
      data[PRECATUR_JURIDICO_DEAL_BANK_DATA_FIELD_NAME],
    );

    await this.globalWorkspaceOrmManager.executeInWorkspaceContext(async () => {
      const dealRepository =
        await this.globalWorkspaceOrmManager.getRepository<PrecaturJuridicoDeal>(
          workspaceId,
          PRECATUR_JURIDICO_DEAL_OBJECT_NAME,
          { shouldBypassPermissionChecks: true },
        );

      const deals = await dealRepository.find({
        where: { id: In(recordIds) },
      });

      const lockedDeal = deals.find(
        (deal) =>
          deal.status === PRECATUR_JURIDICO_DEAL_CLOSED_STAGE_VALUE &&
          normalizeBankData(deal.dadosBancarios) !== newBankData,
      );

      if (isDefined(lockedDeal)) {
        throw new CommonQueryRunnerException(
          `Deal ${lockedDeal.id} bank data is locked after closing`,
          CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
          {
            userFriendlyMessage: msg`Os dados bancários ficam travados depois do Fechado (já foram para o pagamento ao cedente). Para corrigir, peça ao Financeiro para ajustar direto no pagamento.`,
          },
        );
      }
    }, authContext);
  }
}
