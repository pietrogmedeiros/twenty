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
// grava: workflows automáticos (gatilho de registro, agenda, webhook) e agentes
// de IA rodam assim, e um workflow desses sobrescreveria o valor de todas as
// análises. Atenção: workflow rodado à mão (e o "Testar" do editor), o chat de
// IA da barra lateral e o MCP com login agem como a pessoa (tipo "user") e
// gravam, dentro das permissões dela; o hook não tem como distingui-los.
const AUTH_TYPES_ALLOWED_TO_WRITE: WorkspaceAuthContext['type'][] = [
  'apiKey',
  'system',
  'user',
];

export const assertPrecaturContractualFeesNotWritten = (
  authContext: Pick<WorkspaceAuthContext, 'type'>,
  records: Record<string, unknown>[],
  // Na análise: honorariosContratuaisValor; no negócio: analiseHonorariosValor
  fieldName: string = PRECATUR_HONORARIOS_FIELDS.fees,
) => {
  if (AUTH_TYPES_ALLOWED_TO_WRITE.includes(authContext.type)) {
    return;
  }

  for (const record of records) {
    if (Object.prototype.hasOwnProperty.call(record ?? {}, fieldName)) {
      throw new CommonQueryRunnerException(
        `Field ${fieldName} cannot be written by workflows or AI agents`,
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Os honorários contratuais (R$) não podem ser gravados por fluxos automáticos ou agentes. Preencha na análise ou envie pela calculadora.`,
        },
      );
    }
  }
};
