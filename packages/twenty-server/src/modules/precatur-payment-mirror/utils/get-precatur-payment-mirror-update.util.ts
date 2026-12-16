import { getPrecaturDealSummaryUpdate } from 'src/modules/precatur-deal-summary/utils/get-precatur-deal-summary-update.util';
import {
  PRECATUR_PAYMENT_MIRROR_FIELDS,
  type PrecaturPaymentMirrorField,
} from 'src/modules/precatur-payment-mirror/constants/precatur-payment-mirror.constants';

type RecordValues = Record<string, unknown>;

// Campos espelhados que mudam no pagamento para ficar igual ao negócio (sem
// diferença: objeto vazio). Mesma conversão e comparação do Resumo da
// Negociação (texto vazio = nulo; moeda sem valor = nula, em BRL).
export const getPrecaturPaymentMirrorUpdate = (
  payment: RecordValues,
  deal: RecordValues | null,
  mirrorFields: readonly PrecaturPaymentMirrorField[] = PRECATUR_PAYMENT_MIRROR_FIELDS,
): RecordValues =>
  getPrecaturDealSummaryUpdate(
    payment,
    deal,
    mirrorFields.map(({ dealField, paymentField, kind }) => ({
      // No Resumo a origem é a análise e o destino o negócio; aqui a origem é
      // o negócio e o destino o pagamento
      analysisField: dealField,
      dealField: paymentField,
      kind,
    })),
  );
