import { isDefined } from 'twenty-shared/utils';

import {
  PRECATUR_JURIDICO_DEAL_CLOSED_STAGE_VALUE,
  PRECATUR_JURIDICO_DEAL_REJECTED_STAGE_VALUE,
  PRECATUR_JURIDICO_DEAL_STAGE_VALUE,
  PRECATUR_JURIDICO_DEAL_STAND_BY_STAGE_VALUE,
  PRECATUR_JURIDICO_DECISION,
  type PrecaturJuridicoDecision,
} from 'src/modules/precatur-juridico/constants/precatur-juridico.constants';

type StageOption = { value: string; position: number };

export type PrecaturJuridicoGateBlock =
  | 'WAITING_DECISION'
  | 'WAITING_APPROVAL'
  | 'REJECTED';

// Duas travas. Voltar, ficar e ir para "Perdido" ou "Stand by" são sempre
// permitidos (os dois ficam fora da fila, depois do Fechado na lista).
//  1. Sair da etapa "Jurídico" (ou pular por cima dela) exige a pré-análise
//     finalizada ou uma decisão final: o jurídico devolve o negócio ao comercial
//     com valor atualizado e deságio para o closer fazer a proposta.
//  2. Chegar em "Fechado" exige a análise aprovada (Due e Análise definitiva
//     acontecem depois do aceite da proposta). Negócio que já passou do Jurídico
//     sem nenhuma análise ligada (importados) não é afetado.
// Quem sai de "Perdido" ou "Stand by" (fora da fila) é tratado como se
// estivesse antes do Jurídico (10/12/2026): voltar ao funil depois do Jurídico
// exige pré-análise finalizada (ou decisão final) e o Fechado exige a análise
// aprovada. Sem isso, Novo Lead → Stand by/Perdido → Em negociação → Fechado
// pularia o jurídico.
export const getPrecaturJuridicoGateBlock = ({
  stageOptions,
  currentStage,
  targetStage,
  decision,
}: {
  stageOptions: StageOption[];
  currentStage: string | null;
  targetStage: string;
  decision: PrecaturJuridicoDecision | null;
}): PrecaturJuridicoGateBlock | null => {
  if (
    targetStage === PRECATUR_JURIDICO_DEAL_REJECTED_STAGE_VALUE ||
    targetStage === PRECATUR_JURIDICO_DEAL_STAND_BY_STAGE_VALUE
  ) {
    return null;
  }

  const positionOf = (value: string | null) =>
    stageOptions.find((option) => option.value === value)?.position;

  const juridicoPosition = positionOf(PRECATUR_JURIDICO_DEAL_STAGE_VALUE);
  const targetPosition = positionOf(targetStage);

  if (!isDefined(juridicoPosition) || !isDefined(targetPosition)) {
    return null;
  }

  const closedPosition = positionOf(PRECATUR_JURIDICO_DEAL_CLOSED_STAGE_VALUE);
  const isOutOfQueue =
    currentStage === PRECATUR_JURIDICO_DEAL_REJECTED_STAGE_VALUE ||
    currentStage === PRECATUR_JURIDICO_DEAL_STAND_BY_STAGE_VALUE;
  const currentPosition = isOutOfQueue
    ? -Infinity
    : (positionOf(currentStage) ?? -Infinity);

  const isLeavingJuridico =
    targetPosition > juridicoPosition && currentPosition <= juridicoPosition;
  const isReachingClosed =
    isDefined(closedPosition) &&
    targetPosition >= closedPosition &&
    currentStage !== PRECATUR_JURIDICO_DEAL_CLOSED_STAGE_VALUE;
  const isPastJuridicoWithAnalysis =
    currentPosition > juridicoPosition && decision !== null;

  const isApproved =
    decision === PRECATUR_JURIDICO_DECISION.APPROVED ||
    decision === PRECATUR_JURIDICO_DECISION.APPROVED_WITH_CAVEATS;

  if (isReachingClosed && (isLeavingJuridico || isPastJuridicoWithAnalysis)) {
    if (isApproved) {
      return null;
    }

    return decision === PRECATUR_JURIDICO_DECISION.REJECTED
      ? 'REJECTED'
      : 'WAITING_APPROVAL';
  }

  if (isLeavingJuridico) {
    if (
      isApproved ||
      decision === PRECATUR_JURIDICO_DECISION.PRE_ANALYSIS_DONE
    ) {
      return null;
    }

    return decision === PRECATUR_JURIDICO_DECISION.REJECTED
      ? 'REJECTED'
      : 'WAITING_DECISION';
  }

  return null;
};
