const quoteIdentifier = (identifier: string) =>
  `"${identifier.replace(/"/g, '""')}"`;

// Uma única instrução que liga/desliga a reação no JSON gravado:
//   $1 = id da mensagem, $2 = emoji, $3 = id do membro (minúsculo),
//   $4 = conversa (só na conversa direta: a mensagem tem de ser do par).
// O UPDATE trava a linha: duas pessoas reagindo ao mesmo tempo gravam uma
// depois da outra, e o Postgres recalcula o SET da segunda sobre a versão já
// gravada pela primeira (READ COMMITTED), então nenhuma reação se perde, sem
// segurar conexão esperando.
// JSON malformado (não objeto, emoji sem lista) é tratado como vazio. Lista
// que fica vazia some do JSON. Mensagem na lixeira não muda.
// Devolve as reações já gravadas (nenhuma linha: mensagem não encontrada).
export const buildPrecaturChatReactionToggleSql = ({
  schemaName,
  tableName,
  reactionsColumnName,
  conversationColumnName,
}: {
  schemaName: string;
  tableName: string;
  reactionsColumnName: string;
  // Coluna da conversa (conversa direta); sem ela, não filtra por conversa
  conversationColumnName?: string;
}): string => {
  const table = `${quoteIdentifier(schemaName)}.${quoteIdentifier(tableName)}`;
  const reactions = `"t".${quoteIdentifier(reactionsColumnName)}`;
  const base = `(CASE WHEN jsonb_typeof(${reactions}) = 'object' THEN ${reactions} ELSE '{}'::jsonb END)`;
  const list = `(CASE WHEN jsonb_typeof(${base} -> $2::text) = 'array' THEN ${base} -> $2::text ELSE '[]'::jsonb END)`;
  const conversationFilter =
    conversationColumnName !== undefined
      ? ` AND "t".${quoteIdentifier(conversationColumnName)} = $4::uuid`
      : '';

  return [
    'WITH "alterada" AS (',
    `  UPDATE ${table} AS "t"`,
    `  SET ${quoteIdentifier(reactionsColumnName)} = CASE`,
    `    WHEN ${list} ? $3::text THEN CASE`,
    `      WHEN jsonb_array_length(${list} - $3::text) = 0 THEN ${base} - $2::text`,
    `      ELSE jsonb_set(${base}, ARRAY[$2::text], ${list} - $3::text)`,
    '    END',
    `    ELSE jsonb_set(${base}, ARRAY[$2::text], ${list} || jsonb_build_array($3::text))`,
    '  END,',
    '  "updatedAt" = now()',
    `  WHERE "t"."id" = $1::uuid AND "t"."deletedAt" IS NULL${conversationFilter}`,
    `  RETURNING "t".${quoteIdentifier(reactionsColumnName)} AS "reacoes"`,
    ')',
    'SELECT "reacoes" FROM "alterada"',
  ].join('\n');
};
