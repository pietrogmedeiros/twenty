import { msg } from '@lingui/core/macro';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import {
  PRECATUR_FOLLOW_UP_FIELDS,
  PRECATUR_FOLLOW_UP_STATUS,
} from 'src/modules/precatur-follow-up/constants/precatur-follow-up.constants';

// Contador e datas são do sistema: zerar o contador ou adiantar o próximo
// envio faria o WhatsApp oficial disparar de novo (custo e risco de bloqueio).
const SYSTEM_ONLY_FIELDS: string[] = [
  PRECATUR_FOLLOW_UP_FIELDS.sentCount,
  PRECATUR_FOLLOW_UP_FIELDS.nextAt,
  PRECATUR_FOLLOW_UP_FIELDS.enteredStageAt,
];

// Pela tela só dá para pausar ou retomar a sequência
const USER_WRITABLE_STATUSES: (string | null)[] = [
  PRECATUR_FOLLOW_UP_STATUS.ACTIVE,
  PRECATUR_FOLLOW_UP_STATUS.PAUSED,
  null,
];

export const assertPrecaturFollowUpFieldsNotWritten = (
  records: Record<string, unknown>[],
) => {
  for (const record of records) {
    const writtenSystemField = SYSTEM_ONLY_FIELDS.find((fieldName) =>
      Object.prototype.hasOwnProperty.call(record, fieldName),
    );
    const hasStatus = Object.prototype.hasOwnProperty.call(
      record,
      PRECATUR_FOLLOW_UP_FIELDS.status,
    );
    const status = record[PRECATUR_FOLLOW_UP_FIELDS.status];

    if (
      writtenSystemField !== undefined ||
      (hasStatus &&
        !USER_WRITABLE_STATUSES.includes(
          typeof status === 'string' ? status : null,
        ))
    ) {
      throw new CommonQueryRunnerException(
        `Follow-up control field ${writtenSystemField ?? PRECATUR_FOLLOW_UP_FIELDS.status} is system-only`,
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Os campos de controle do follow-up são do sistema. Dá para pausar ou retomar a sequência; o resto é automático.`,
        },
      );
    }
  }
};
