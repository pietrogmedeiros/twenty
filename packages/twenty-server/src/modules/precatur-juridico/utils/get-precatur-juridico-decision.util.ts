import {
  PRECATUR_JURIDICO_ANALYSIS_STATUS,
  PRECATUR_JURIDICO_DECISION,
  type PrecaturJuridicoDecision,
} from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';

// Status da Análise Jurídica → decisão mostrada no card do negócio.
// Sem decisão final, mostra a etapa: aguardando pré-análise (Pré-análise e
// Direito creditório), aguardando Due, análise definitiva ou documentação.
export const getPrecaturJuridicoDecision = (
  analysisStatus: string | null | undefined,
): PrecaturJuridicoDecision => {
  switch (analysisStatus) {
    case PRECATUR_JURIDICO_ANALYSIS_STATUS.PRE_ANALYSIS_DONE:
      return PRECATUR_JURIDICO_DECISION.PRE_ANALYSIS_DONE;
    case PRECATUR_JURIDICO_ANALYSIS_STATUS.DUE:
      return PRECATUR_JURIDICO_DECISION.WAITING_DUE;
    case PRECATUR_JURIDICO_ANALYSIS_STATUS.FINAL_ANALYSIS:
      return PRECATUR_JURIDICO_DECISION.WAITING_FINAL_ANALYSIS;
    case PRECATUR_JURIDICO_ANALYSIS_STATUS.DOCUMENTATION:
      return PRECATUR_JURIDICO_DECISION.WAITING_DOCUMENTATION;
    case PRECATUR_JURIDICO_ANALYSIS_STATUS.APPROVED:
      return PRECATUR_JURIDICO_DECISION.APPROVED;
    case PRECATUR_JURIDICO_ANALYSIS_STATUS.APPROVED_WITH_CAVEATS:
      return PRECATUR_JURIDICO_DECISION.APPROVED_WITH_CAVEATS;
    case PRECATUR_JURIDICO_ANALYSIS_STATUS.REJECTED:
      return PRECATUR_JURIDICO_DECISION.REJECTED;
    default:
      return PRECATUR_JURIDICO_DECISION.WAITING;
  }
};

// Para as travas do negócio: Due, Análise definitiva e Documentação só existem depois da
// pré-análise finalizada (e do aceite), então contam como pré-análise
// finalizada (o negócio pode sair do Jurídico); o Fechado segue exigindo a
// aprovação.
const ANALYSIS_STATUSES_PAST_PRE_ANALYSIS: readonly string[] = [
  PRECATUR_JURIDICO_ANALYSIS_STATUS.DUE,
  PRECATUR_JURIDICO_ANALYSIS_STATUS.FINAL_ANALYSIS,
  PRECATUR_JURIDICO_ANALYSIS_STATUS.DOCUMENTATION,
];

export const getPrecaturJuridicoGateDecision = (
  analysisStatus: string | null | undefined,
): PrecaturJuridicoDecision =>
  typeof analysisStatus === 'string' &&
  ANALYSIS_STATUSES_PAST_PRE_ANALYSIS.includes(analysisStatus)
    ? PRECATUR_JURIDICO_DECISION.PRE_ANALYSIS_DONE
    : getPrecaturJuridicoDecision(analysisStatus);

// Análise parada em "Perdido no comercial" vale pela etapa em que estava: o
// negócio recuperado volta com a mesma decisão (aprovado volta aprovado),
// então as travas e o espelho leem essa etapa, não a de perda.
export const getPrecaturJuridicoEffectiveAnalysisStatus = (analysis: {
  status?: string | null;
  etapaAntesPerdaComercial?: string | null;
}): string | null =>
  analysis.status === PRECATUR_JURIDICO_ANALYSIS_STATUS.COMMERCIAL_LOSS
    ? (analysis.etapaAntesPerdaComercial ??
      PRECATUR_JURIDICO_ANALYSIS_STATUS.PENDING)
    : (analysis.status ?? null);
