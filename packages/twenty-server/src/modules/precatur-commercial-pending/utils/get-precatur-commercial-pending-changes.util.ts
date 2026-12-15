import {
  PRECATUR_COMMERCIAL_PENDING_ANALYSIS_FIELD,
  PRECATUR_COMMERCIAL_PENDING_TAG,
} from 'src/modules/precatur-commercial-pending/constants/precatur-commercial-pending.constants';

type AnalysisValues = Record<string, unknown> & { id?: string };

export type PrecaturCommercialPendingChange = {
  analysisId: string;
  change: 'added' | 'removed';
  // Quem marcou ou tirou a tag (vazio quando foi o sistema)
  actorMemberId?: string;
};

const hasTag = (record: AnalysisValues | null | undefined) => {
  const tags = record?.[PRECATUR_COMMERCIAL_PENDING_ANALYSIS_FIELD];

  return Array.isArray(tags) && tags.includes(PRECATUR_COMMERCIAL_PENDING_TAG);
};

// Análises que ganharam ou perderam a tag "Pendência comercial" (criação com
// a tag conta como "ganhou"; mudança em outro campo não conta)
export const getPrecaturCommercialPendingChanges = (
  events: {
    before?: AnalysisValues | null;
    after?: AnalysisValues | null;
    workspaceMemberId?: string | null;
  }[],
): PrecaturCommercialPendingChange[] =>
  events.flatMap(({ before, after, workspaceMemberId }) => {
    const analysisId = after?.id ?? before?.id;

    if (typeof analysisId !== 'string') {
      return [];
    }

    const had = hasTag(before);
    const has = hasTag(after);

    if (had === has) {
      return [];
    }

    return [
      {
        analysisId,
        change: has ? 'added' : 'removed',
        ...(typeof workspaceMemberId === 'string'
          ? { actorMemberId: workspaceMemberId }
          : {}),
      },
    ];
  });

// Texto do aviso ao closer. "details" = o que o advogado escreveu em
// "Pendências" (texto simples), já cortado
export const buildPrecaturCommercialPendingMessage = ({
  change,
  lawyerName,
  details,
}: {
  change: 'added' | 'removed';
  lawyerName: string | null;
  details: string | null;
}) => {
  const byLawyer = lawyerName ? ` (${lawyerName})` : '';

  if (change === 'removed') {
    return `o jurídico${byLawyer} retirou a "Pendência comercial" deste negócio: a pendência foi resolvida.`;
  }

  return `o jurídico${byLawyer} marcou "Pendência comercial" neste negócio. ${
    details
      ? `O que falta: ${details}`
      : 'Veja com o advogado o que falta (campo "Pendências" da análise).'
  }`;
};

// "Pendências" é texto rico: o markdown vira uma linha, cortada
export const toPrecaturCommercialPendingDetails = (
  pendencias: unknown,
  maxLength: number,
): string | null => {
  const markdown = (pendencias as { markdown?: string | null } | null)
    ?.markdown;

  if (typeof markdown !== 'string') {
    return null;
  }

  const text = markdown
    .replace(/[#*_`>]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (text === '') {
    return null;
  }

  return text.length > maxLength
    ? `${text.slice(0, maxLength - 1).trimEnd()}…`
    : text;
};
