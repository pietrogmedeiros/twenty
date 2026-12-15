import { buildPrecaturChatReactionToggleSql } from 'src/modules/precatur-chat/utils/build-precatur-chat-reaction-toggle-sql.util';

describe('buildPrecaturChatReactionToggleSql', () => {
  it('should toggle in a single UPDATE that returns the saved reactions', () => {
    const sql = buildPrecaturChatReactionToggleSql({
      schemaName: 'workspace_abc',
      tableName: '_mensagemChat',
      reactionsColumnName: 'reacoes',
    });

    expect(sql.match(/UPDATE/g)).toHaveLength(1);
    expect(sql).toContain('UPDATE "workspace_abc"."_mensagemChat" AS "t"');
    // Liga quando não está, desliga quando está, apaga a lista vazia
    expect(sql).toContain('? $3::text');
    expect(sql).toContain('|| jsonb_build_array($3::text)');
    expect(sql).toContain('jsonb_array_length(');
    // JSON malformado vira vazio; mensagem na lixeira não muda
    expect(sql).toContain('jsonb_typeof("t"."reacoes") = \'object\'');
    expect(sql).toContain('"t"."deletedAt" IS NULL');
    expect(sql).toContain('RETURNING "t"."reacoes" AS "reacoes"');
    expect(sql).not.toContain('$4');
    // Nada de lock explícito: o UPDATE trava a linha
    expect(sql).not.toMatch(/advisory|FOR UPDATE/i);
  });

  it('should filter by the conversation and quote identifiers', () => {
    const sql = buildPrecaturChatReactionToggleSql({
      schemaName: 'workspace_abc',
      tableName: '_mensagem"Direta',
      reactionsColumnName: 'reacoes',
      conversationColumnName: 'conversaDiretaId',
    });

    expect(sql).toContain('"_mensagem""Direta"');
    expect(sql).toContain('AND "t"."conversaDiretaId" = $4::uuid');
  });
});
