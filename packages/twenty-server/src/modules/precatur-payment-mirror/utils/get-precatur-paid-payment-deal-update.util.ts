import { getPrecaturDealSummaryUpdate } from 'src/modules/precatur-deal-summary/utils/get-precatur-deal-summary-update.util';
import { PRECATUR_PAYMENT_MIRROR_FROZEN_FIELDS } from 'src/modules/precatur-payment-mirror/constants/precatur-payment-mirror.constants';
import {
  isPrecaturPaymentMirrored,
  isPrecaturPaymentPaid,
} from 'src/modules/precatur-payment-mirror/utils/is-precatur-payment-mirrored.util';

type RecordValues = Record<string, unknown>;

// Pagamento ao cedente PAGO cujo Valor / Valor de aquisição / dados bancários
// mudaram nesta gravação: o que gravar no negócio para ficar igual (vazio = nada a fazer).
// Só os valores que mudaram voltam; o negócio já igual não é regravado.
export const getPrecaturPaidPaymentDealUpdate = (
  before: RecordValues | null | undefined,
  after: RecordValues | null | undefined,
  deal: RecordValues,
): RecordValues => {
  if (!isPrecaturPaymentMirrored(after) || !isPrecaturPaymentPaid(after)) {
    return {};
  }

  const changed = PRECATUR_PAYMENT_MIRROR_FROZEN_FIELDS.filter(
    (field) =>
      Object.keys(
        getPrecaturDealSummaryUpdate(
          { x: before?.[field.paymentField] },
          {
            y: after?.[field.paymentField],
          },
          [{ analysisField: 'y', dealField: 'x', kind: field.kind }],
        ),
      ).length > 0,
  );

  // Origem = pagamento, destino = negócio (o inverso do espelho)
  return getPrecaturDealSummaryUpdate(
    deal,
    after ?? null,
    changed.map(({ dealField, paymentField, kind }) => ({
      analysisField: paymentField,
      dealField,
      kind,
    })),
  );
};
