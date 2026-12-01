import { TIMELINE_HIDDEN_DIFF_FIELD_NAMES } from '@/activities/timeline-activities/constants/TimelineHiddenDiffFieldNames';

export type TimelineDiffEntry = [string, { before: unknown; after: unknown }];

// Mudanças que fazem sentido para quem lê o Histórico (sem os campos de
// controle do sistema). Se não sobrar nenhuma, o evento nem aparece.
export const getVisibleTimelineDiffEntries = (
  diff: Record<string, { before: unknown; after: unknown }> | null | undefined,
): TimelineDiffEntry[] =>
  Object.entries(diff ?? {}).filter(
    ([diffKey]) => !TIMELINE_HIDDEN_DIFF_FIELD_NAMES.includes(diffKey),
  );
