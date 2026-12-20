// Id do rascunho do registro no record store (nunca vai ao servidor)
export const PRECATUR_STAGE_MOVE_DRAFT_RECORD_ID_PREFIX =
  'precatur-stage-move-draft:';

export const getPrecaturStageMoveDraftRecordId = (recordId: string) =>
  `${PRECATUR_STAGE_MOVE_DRAFT_RECORD_ID_PREFIX}${recordId}`;

export const isPrecaturStageMoveDraftRecordId = (recordId: string) =>
  recordId.startsWith(PRECATUR_STAGE_MOVE_DRAFT_RECORD_ID_PREFIX);
