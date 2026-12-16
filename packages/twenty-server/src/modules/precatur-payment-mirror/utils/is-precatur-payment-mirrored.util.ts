import { isNonEmptyString } from '@sniptt/guards';

import {
  PRECATUR_PAYMENT_MIRROR_ASSIGNOR_TYPE,
  PRECATUR_PAYMENT_MIRROR_FIELDS,
  PRECATUR_PAYMENT_MIRROR_PAID_STATUSES,
  PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD,
  PRECATUR_PAYMENT_MIRROR_PAYMENT_STATUS_FIELD,
  PRECATUR_PAYMENT_MIRROR_PAYMENT_TYPE_FIELD,
  type PrecaturPaymentMirrorField,
} from 'src/modules/precatur-payment-mirror/constants/precatur-payment-mirror.constants';

type RecordValues = Record<string, unknown> | null | undefined;

// Pagamento que espelha o negócio: ligado a uma negociação e ao cedente. Sem
// tipo também conta (o "+" cria vazio e o Jurídico completa o tipo depois).
export const isPrecaturPaymentMirrored = (payment: RecordValues): boolean => {
  const type = payment?.[PRECATUR_PAYMENT_MIRROR_PAYMENT_TYPE_FIELD];

  return (
    isNonEmptyString(payment?.[PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD]) &&
    (!isNonEmptyString(type) || type === PRECATUR_PAYMENT_MIRROR_ASSIGNOR_TYPE)
  );
};

export const isPrecaturPaymentPaid = (payment: RecordValues): boolean => {
  const status = payment?.[PRECATUR_PAYMENT_MIRROR_PAYMENT_STATUS_FIELD];

  return (
    typeof status === 'string' &&
    PRECATUR_PAYMENT_MIRROR_PAID_STATUSES.includes(status)
  );
};

// Campos que espelham o negócio NESTE pagamento: nenhum se ele não espelha;
// sem os valores se ele já foi pago (congelados)
export const getPrecaturPaymentMirrorFieldsFor = (
  payment: RecordValues,
  mirrorFields: readonly PrecaturPaymentMirrorField[] = PRECATUR_PAYMENT_MIRROR_FIELDS,
): PrecaturPaymentMirrorField[] => {
  if (!isPrecaturPaymentMirrored(payment)) {
    return [];
  }

  const paid = isPrecaturPaymentPaid(payment);

  return mirrorFields.filter(
    ({ frozenWhenPaid }) => !(paid && frozenWhenPaid === true),
  );
};
