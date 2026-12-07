import { msg } from '@lingui/core/macro';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PRECATUR_HONORARIOS_FIELDS } from 'src/modules/precatur-honorarios/constants/precatur-honorarios.constants';

// Quem grava "Honorários contratuais (R$)" é a integração da pré-análise
// (chave de API) ou o próprio sistema. Pessoas (tela ou API com login) não, e
// "application" também não: workflows automáticos e agentes de IA rodam assim,
// e qualquer um que monte um workflow conseguiria sobrescrever o valor.
const AUTH_TYPES_ALLOWED_TO_WRITE: WorkspaceAuthContext['type'][] = [
  'apiKey',
  'system',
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
        `Field ${PRECATUR_HONORARIOS_FIELDS.fees} is filled by the pre-analysis`,
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Os honorários contratuais (R$) vêm da pré-análise (memorial da calculadora). Para corrigir o valor, refaça a pré-análise.`,
        },
      );
    }
  }
};
