import { type ObjectRecord } from '@/object-record/types/ObjectRecord';
import { type PrecaturChatReactions } from '@/precatur-chat/types/PrecaturChatReactions';

// Trecho citado em cima de uma resposta (o servidor monta)
export type PrecaturChatReplySnapshot = {
  mensagemId: string;
  autorId: string | null;
  autorNome: string;
  texto: string;
  temAnexo: boolean;
  criadaEm: string | null;
};

// "Encaminhada de ..." (o servidor monta a partir da original)
export type PrecaturChatForwardOrigin = {
  mensagemId: string;
  autorId: string | null;
  autorNome: string;
  criadaEm: string | null;
  objeto: string | null;
  registroId: string | null;
  registroLabel: string | null;
};

export type PrecaturChatMessage = ObjectRecord & {
  body: string | null;
  targetObjectNameSingular: string | null;
  targetRecordId: string | null;
  targetRecordLabel: string | null;
  mentionedWorkspaceMemberIds: string[] | null;
  attachmentIds: string[] | null;
  createdAt: string;
  editedAt: string | null;
  // Texto de antes de cada edição (o servidor grava); ausente sem o campo
  versoesAnteriores?: { body: string | null; writtenAt: string }[] | null;
  respondeMensagemId?: string | null;
  respondeTrecho?: PrecaturChatReplySnapshot | null;
  encaminhadaDeMensagemId?: string | null;
  encaminhadaDe?: PrecaturChatForwardOrigin | null;
  // Reações (o servidor grava); ausente sem o campo
  reacoes?: PrecaturChatReactions | null;
  createdBy: {
    source: string;
    workspaceMemberId: string | null;
    name: string;
  } | null;
};
