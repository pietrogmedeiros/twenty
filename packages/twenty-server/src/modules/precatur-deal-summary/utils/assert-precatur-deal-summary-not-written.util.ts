import { msg } from '@lingui/core/macro';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PRECATUR_DEAL_SUMMARY_DEAL_FIELD_NAMES } from 'src/modules/precatur-deal-summary/constants/precatur-deal-summary.constants';

// Os campos espelhados da análise só mudam pela análise: o sistema recopia.
// Pessoas (tela ou API com login) e "application" (workflows, agentes de IA)
// não gravam. A chave de API passa: é por ela que o script de carga inicial
// preenche os negócios que já existiam.
const AUTH_TYPES_ALLOWED_TO_WRITE: WorkspaceAuthContext['type'][] = [
  'apiKey',
  'system',
];

export const assertPrecaturDealSummaryNotWritten = (
  authContext: Pick<WorkspaceAuthContext, 'type'>,
  records: Record<string, unknown>[],
) => {
  if (AUTH_TYPES_ALLOWED_TO_WRITE.includes(authContext.type)) {
    return;
  }

  for (const record of records) {
    const writtenField = PRECATUR_DEAL_SUMMARY_DEAL_FIELD_NAMES.find(
      (fieldName) =>
        Object.prototype.hasOwnProperty.call(record ?? {}, fieldName),
    );

    if (writtenField !== undefined) {
      throw new CommonQueryRunnerException(
        `Field ${writtenField} is copied from the legal analysis`,
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Este campo vem da Análise Jurídica e é atualizado sozinho. Para corrigir, altere a análise.`,
        },
      );
    }
  }
};
