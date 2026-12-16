import { isNonEmptyString } from '@sniptt/guards';

import {
  PRECATUR_PAYMENT_MIRROR_FIELDS,
  PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD,
  type PrecaturPaymentMirrorField,
} from 'src/modules/precatur-payment-mirror/constants/precatur-payment-mirror.constants';
import { getPrecaturPaymentMirrorFieldsFor } from 'src/modules/precatur-payment-mirror/utils/is-precatur-payment-mirrored.util';

type RecordValues = Record<string, unknown>;

const DEAL_RELATION_FIELD = 'negociacao';
// Forma de relação que não sabemos ler: conta como ligada (trava na dúvida)
const UNKNOWN_DEAL = 'unknown-deal';

const writes = (data: RecordValues, fieldName: string) =>
  Object.prototype.hasOwnProperty.call(data ?? {}, fieldName);

// Negócio que a gravação liga ao pagamento, quando vem pela relação
// ("negociacao") em vez da coluna: { connect: { where: { id } } } liga,
// { disconnect: true } desliga
const getDealIdFromRelationWrite = (value: unknown): string | null => {
  if (value === null) {
    return null;
  }

  const relation = value as {
    connect?: { where?: { id?: unknown } };
    disconnect?: unknown;
  };

  if (relation?.disconnect === true) {
    return null;
  }

  const connectedId = relation?.connect?.where?.id;

  return isNonEmptyString(connectedId) ? connectedId : UNKNOWN_DEAL;
};

// Campo espelhado que a gravação toca e que só o sistema pode gravar.
// "data" é o que chega na gravação; "current" é o pagamento como está (nulo na
// criação). Vale o pagamento como fica DEPOIS da gravação: ligar ao negócio e
// mudar o valor na mesma chamada trava; virar "Recebimento do ente", desligar
// do negócio ou marcar como pago na mesma chamada libera.
export const getPrecaturPaymentMirrorWrittenField = (
  data: RecordValues,
  current: RecordValues | null,
): PrecaturPaymentMirrorField | undefined => {
  const touched = PRECATUR_PAYMENT_MIRROR_FIELDS.filter(({ paymentField }) =>
    writes(data, paymentField),
  );

  if (touched.length === 0) {
    return undefined;
  }

  const paymentAfter: RecordValues = { ...(current ?? {}), ...(data ?? {}) };

  if (
    writes(data, DEAL_RELATION_FIELD) &&
    !writes(data, PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD)
  ) {
    paymentAfter[PRECATUR_PAYMENT_MIRROR_PAYMENT_DEAL_FIELD] =
      getDealIdFromRelationWrite(data[DEAL_RELATION_FIELD]);
  }

  const lockedFields = new Set(
    getPrecaturPaymentMirrorFieldsFor(paymentAfter).map(
      ({ paymentField }) => paymentField,
    ),
  );

  return touched.find(({ paymentField }) => lockedFields.has(paymentField));
};
