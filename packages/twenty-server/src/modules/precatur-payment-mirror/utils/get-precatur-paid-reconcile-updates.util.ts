import { getPrecaturDealSummaryUpdate } from 'src/modules/precatur-deal-summary/utils/get-precatur-deal-summary-update.util';
import {
  PRECATUR_PAYMENT_MIRROR_FROZEN_FIELDS,
  type PrecaturPaymentMirrorField,
} from 'src/modules/precatur-payment-mirror/constants/precatur-payment-mirror.constants';

type RecordValues = Record<string, unknown>;

// Valor que fica em "to[toField]" para igualar "from[fromField]" (vazio:
// já são iguais), com a conversão e a comparação do espelho
const updateToMatch = (
  to: RecordValues,
  toField: string,
  from: RecordValues | null,
  fromField: string,
  kind: PrecaturPaymentMirrorField['kind'],
) =>
  getPrecaturDealSummaryUpdate(to, from, [
    { analysisField: fromField, dealField: toField, kind },
  ]);

const isEmptyValue = (
  value: unknown,
  kind: PrecaturPaymentMirrorField['kind'],
) =>
  Object.keys(updateToMatch({ v: value }, 'v', null, 'v', kind)).length === 0;

// Campos que congelam e mudaram nesta gravação do pagamento
export const getChangedFrozenPaymentFields = (
  before: RecordValues | null | undefined,
  after: RecordValues | null | undefined,
): string[] =>
  PRECATUR_PAYMENT_MIRROR_FROZEN_FIELDS.filter(
    ({ paymentField, kind }) =>
      Object.keys(
        updateToMatch(
          { v: before?.[paymentField] },
          'v',
          { v: after?.[paymentField] },
          'v',
          kind,
        ),
      ).length > 0,
  ).map(({ paymentField }) => paymentField);

// Acerto entre um pagamento ao cedente que acabou de ficar pago e o negócio,
// campo a campo, nos campos que congelam:
// - só um lado tem valor: ele preenche o outro;
// - os dois têm valores diferentes: preferDeal (o Financeiro marcou como pago
//   o que a tela mostrava, cópia do negócio; diferença = cópia ainda não
//   feita, ex.: o comercial mudou segundos antes) → o negócio vale; senão
//   (pagamento criado, ligado ou restaurado já pago: ele é o registro do que
//   foi pago) → o pagamento vale.
// skipPaymentFields: digitados na mesma gravação (a cópia de volta já cuida).
export const getPrecaturPaidReconcileUpdates = (
  payment: RecordValues,
  deal: RecordValues,
  {
    preferDeal,
    skipPaymentFields = [],
  }: { preferDeal: boolean; skipPaymentFields?: string[] },
): { paymentUpdate: RecordValues; dealUpdate: RecordValues } => {
  const paymentUpdate: RecordValues = {};
  const dealUpdate: RecordValues = {};

  for (const {
    paymentField,
    dealField,
    kind,
  } of PRECATUR_PAYMENT_MIRROR_FROZEN_FIELDS) {
    if (skipPaymentFields.includes(paymentField)) {
      continue;
    }

    const fromDeal = updateToMatch(
      payment,
      paymentField,
      deal,
      dealField,
      kind,
    );

    if (Object.keys(fromDeal).length === 0) {
      continue;
    }

    const paymentEmpty = isEmptyValue(payment[paymentField], kind);
    const dealEmpty = isEmptyValue(deal[dealField], kind);

    if (paymentEmpty || (preferDeal && !dealEmpty)) {
      Object.assign(paymentUpdate, fromDeal);
    } else {
      Object.assign(
        dealUpdate,
        updateToMatch(deal, dealField, payment, paymentField, kind),
      );
    }
  }

  return { paymentUpdate, dealUpdate };
};
