import { PRECATUR_CHAT_DEAL_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturChatDealObjectName';
import { PRECATUR_CHAT_PRECATORIO_OBJECT_NAME } from '@/precatur-chat/constants/PrecaturChatPrecatorioObjectName';
import { PRECATUR_CHAT_CASE_OBJECTS } from '@/precatur-chat/constants/PrecaturChatThreadAnchors';
import { type PrecaturChatTarget } from '@/precatur-chat/types/PrecaturChatTarget';
import { isDefined } from 'twenty-shared/utils';

type RelatedRecord = { id?: unknown; name?: unknown } | null | undefined;

export type PrecaturChatDeal = { id: string; name?: string | null };

export type PrecaturChatThreadTarget = PrecaturChatTarget & {
  // Nome do negócio quando a conversa é a do caso (vinda de outro registro)
  anchorLabel: string | null;
  isAnchored: boolean;
  // Ainda buscando o negócio do caso: não mostrar (nem gravar em) conversa
  // nenhuma, para a mensagem não cair na conversa errada
  isResolving: boolean;
  // Precatório com vários credores: cada negócio tem a própria conversa
  hasSeveralDeals: boolean;
};

const getRelatedId = (relatedRecord: RelatedRecord) =>
  typeof relatedRecord?.id === 'string' ? relatedRecord.id : null;

const getRelatedName = (relatedRecord: RelatedRecord) =>
  typeof relatedRecord?.name === 'string' ? relatedRecord.name : null;

// Precatório cujos negócios precisam ser consultados para achar a conversa
// (null quando o registro já tem negócio ou não se liga a precatório)
export const getPrecaturChatPrecatorioIdToResolve = ({
  target,
  record,
}: {
  target: PrecaturChatTarget;
  record: Record<string, unknown> | null | undefined;
}): string | null => {
  const caseObject =
    PRECATUR_CHAT_CASE_OBJECTS[target.targetObjectNameSingular];

  if (!isDefined(caseObject)) {
    return null;
  }

  if (
    target.targetObjectNameSingular === PRECATUR_CHAT_PRECATORIO_OBJECT_NAME
  ) {
    return target.targetRecordId;
  }

  if (!isDefined(record)) {
    return null;
  }

  if (
    isDefined(caseObject.dealRelationFieldName) &&
    isDefined(
      getRelatedId(record[caseObject.dealRelationFieldName] as RelatedRecord),
    )
  ) {
    return null;
  }

  return isDefined(caseObject.precatorioRelationFieldName)
    ? getRelatedId(
        record[caseObject.precatorioRelationFieldName] as RelatedRecord,
      )
    : null;
};

// De qual registro é a conversa da página (ver PRECATUR_CHAT_CASE_OBJECTS).
// record: o registro da página com as relações do caso (undefined = carregando;
// null = não encontrado). precatorioDeals: negócios do precatório, até 2
// (undefined = carregando ou não consultado).
export const getPrecaturChatThreadTarget = ({
  target,
  record,
  precatorioDeals,
}: {
  target: PrecaturChatTarget;
  record: Record<string, unknown> | null | undefined;
  precatorioDeals: PrecaturChatDeal[] | undefined;
}): PrecaturChatThreadTarget => {
  const ownThread: PrecaturChatThreadTarget = {
    ...target,
    anchorLabel: null,
    isAnchored: false,
    isResolving: false,
    hasSeveralDeals: false,
  };
  const caseObject =
    PRECATUR_CHAT_CASE_OBJECTS[target.targetObjectNameSingular];

  if (!isDefined(caseObject)) {
    return ownThread;
  }

  const isPrecatorio =
    target.targetObjectNameSingular === PRECATUR_CHAT_PRECATORIO_OBJECT_NAME;

  if (!isPrecatorio && record === undefined) {
    return { ...ownThread, isResolving: true };
  }

  if (isDefined(caseObject.dealRelationFieldName) && isDefined(record)) {
    const deal = record[caseObject.dealRelationFieldName] as RelatedRecord;
    const dealId = getRelatedId(deal);

    if (isDefined(dealId)) {
      return {
        ...ownThread,
        targetObjectNameSingular: PRECATUR_CHAT_DEAL_OBJECT_NAME,
        targetRecordId: dealId,
        anchorLabel: getRelatedName(deal),
        isAnchored: true,
      };
    }
  }

  const precatorioId = getPrecaturChatPrecatorioIdToResolve({ target, record });

  if (!isDefined(precatorioId)) {
    return ownThread;
  }

  if (precatorioDeals === undefined) {
    return { ...ownThread, isResolving: true };
  }

  if (precatorioDeals.length === 1) {
    const [deal] = precatorioDeals;

    return {
      ...ownThread,
      targetObjectNameSingular: PRECATUR_CHAT_DEAL_OBJECT_NAME,
      targetRecordId: deal.id,
      anchorLabel: deal.name ?? null,
      isAnchored: true,
    };
  }

  return { ...ownThread, hasSeveralDeals: precatorioDeals.length > 1 };
};
