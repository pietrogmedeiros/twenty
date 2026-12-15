import { type FlatObjectMetadata } from 'src/engine/metadata-modules/flat-object-metadata/types/flat-object-metadata.type';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { computeObjectTargetTable } from 'src/engine/utils/compute-object-target-table.util';
import { getWorkspaceSchemaName } from 'src/engine/workspace-datasource/utils/get-workspace-schema-name.util';
import {
  PRECATUR_CHAT_REACTIONS_FIELD_NAME,
  type PrecaturChatReactions,
} from 'src/modules/precatur-chat/constants/precatur-chat-reactions.constant';
import { buildPrecaturChatReactionToggleSql } from 'src/modules/precatur-chat/utils/build-precatur-chat-reaction-toggle-sql.util';
import { normalizePrecaturChatReactions } from 'src/modules/precatur-chat/utils/toggle-precatur-chat-reaction.util';

// O Postgres devolve as linhas direto num WITH ... SELECT; um UPDATE solto
// viria como [linhas, quantidade]. Aceita os dois formatos.
const extractRows = (result: unknown): Record<string, unknown>[] => {
  if (!Array.isArray(result)) {
    return [];
  }

  return Array.isArray(result[0])
    ? (result[0] as Record<string, unknown>[])
    : (result as Record<string, unknown>[]);
};

// Liga/desliga a reação numa instrução só (ver buildPrecaturChatReaction
// ToggleSql). Grava só o campo de reações: não passa pelas travas de edição
// (não marca "editada" nem guarda versão) e não dispara menção, sino nem
// e-mail. SQL direto não emite evento do Twenty: quem precisa de tempo real
// emite depois (PrecaturChatReactionService). Mensagem não encontrada: null.
export const togglePrecaturChatReactionAtomically = async ({
  globalWorkspaceOrmManager,
  workspaceId,
  flatObjectMetadata,
  messageId,
  emoji,
  workspaceMemberId,
  conversation,
}: {
  globalWorkspaceOrmManager: GlobalWorkspaceOrmManager;
  workspaceId: string;
  flatObjectMetadata: Pick<
    FlatObjectMetadata,
    'nameSingular' | 'applicationUniversalIdentifier'
  >;
  messageId: string;
  emoji: string;
  workspaceMemberId: string;
  // Conversa direta: a mensagem tem de ser desta conversa
  conversation?: { columnName: string; id: string };
}): Promise<PrecaturChatReactions | null> => {
  const dataSource =
    await globalWorkspaceOrmManager.getGlobalWorkspaceDataSource();

  const sql = buildPrecaturChatReactionToggleSql({
    schemaName: getWorkspaceSchemaName(workspaceId),
    tableName: computeObjectTargetTable(flatObjectMetadata),
    reactionsColumnName: PRECATUR_CHAT_REACTIONS_FIELD_NAME,
    conversationColumnName: conversation?.columnName,
  });
  const parameters = [
    messageId,
    emoji,
    workspaceMemberId.toLowerCase(),
    ...(conversation !== undefined ? [conversation.id] : []),
  ];

  const [row] = extractRows(
    await dataSource.query(sql, parameters, undefined, {
      shouldBypassPermissionChecks: true,
    }),
  );

  return row === undefined ? null : normalizePrecaturChatReactions(row.reacoes);
};
