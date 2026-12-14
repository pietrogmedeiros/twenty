import { msg } from '@lingui/core/macro';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PRECATUR_HONORARIOS_FIELDS } from 'src/modules/precatur-honorarios/constants/precatur-honorarios.constants';

// Quem grava "Honorários contratuais (R$)": a integração da pré-análise (chave
// de API), o próprio sistema e pessoas (tela ou API com login), que digitam o
// valor quando a conta foi feita fora da calculadora. O que a pessoa pode
// editar continua decidido pelas permissões da função dela. "application" não
// grava: workflows automáticos e agentes de IA rodam assim, e qualquer um que
// monte um workflow conseguiria sobrescrever o valor de todas as análises.
const AUTH_TYPES_ALLOWED_TO_WRITE: WorkspaceAuthContext['type'][] = [
  'apiKey',
  'system',
  'user',
];

export const assertPrecaturContractualFeesNotWritten = (
  authContext: Pick<WorkspaceAuthContext, 'type'>,
  records: Record<string, unknown>[],
) => {
  if (AUTH_TYPES_ALLOWED_TO_WRITE.includes(authContext.type)) {
    return;
  }

  for (const record of records) {
    if (
      Object.prototype.hasOwnProperty.call(
        record,
        PRECATUR_HONORARIOS_FIELDS.fees,
      )
    ) {
      throw new CommonQueryRunnerException(
        `Field ${PRECATUR_HONORARIOS_FIELDS.fees} cannot be written by workflows or AI agents`,
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Os honorários contratuais (R$) não podem ser gravados por fluxos automáticos ou agentes. Preencha na análise ou envie pela calculadora.`,
        },
      );
    }
  }
};
