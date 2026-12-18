import { type PrecaturStageMoveCheck } from '@/precatur-stage-move/types/PrecaturStageMoveCheck';

// Mudança de etapa barrada por campos obrigatórios, à espera do pop-up
export type PrecaturStageMoveRequest = {
  objectNameSingular: string;
  recordId: string;
  check: PrecaturStageMoveCheck;
  // O que mais ia junto com a etapa (ex.: a posição do card no Kanban)
  extraInput?: Record<string, unknown>;
};
