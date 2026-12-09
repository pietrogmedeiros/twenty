import { isDefined } from 'twenty-shared/utils';

import { PRECATUR_JURIDICO_REJECTION_REASON_LABELS } from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';

const clean = (value: string | null | undefined) => {
  const trimmed = value?.trim();

  return isDefined(trimmed) && trimmed.length > 0 ? trimmed : undefined;
};

// Rótulo do motivo da reprovação (valor desconhecido aparece como veio)
export const getPrecaturJuridicoRejectionReasonLabel = (
  reason: string | null | undefined,
): string | undefined => {
  const value = clean(reason);

  return isDefined(value)
    ? (PRECATUR_JURIDICO_REJECTION_REASON_LABELS[value] ?? value)
    : undefined;
};

// "Detalhe da perda" do negócio reprovado no jurídico: quem reprovou, o
// motivo e o detalhe que a advogada escreveu na análise. Ex.:
// "Reprovado no jurídico por Vitória Rossato: Bloqueio / penhora do crédito —
// há bloqueio do precatório no cumprimento coletivo"
export const buildPrecaturJuridicoLossDetail = ({
  actorName,
  reason,
  detail,
}: {
  actorName?: string | null;
  reason?: string | null;
  detail?: string | null;
}): string => {
  const by = clean(actorName);
  const label = getPrecaturJuridicoRejectionReasonLabel(reason);
  const text = clean(detail);

  return `Reprovado no jurídico${isDefined(by) ? ` por ${by}` : ''}${isDefined(label) ? `: ${label}` : ''}${isDefined(text) ? ` — ${text}` : ''}`;
};
