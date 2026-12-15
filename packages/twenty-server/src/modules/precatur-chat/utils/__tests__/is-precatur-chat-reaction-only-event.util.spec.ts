import { isPrecaturChatReactionOnlyEvent } from 'src/modules/precatur-chat/utils/is-precatur-chat-reaction-only-event.util';

const diffOf = (...fieldNames: string[]) => ({
  properties: {
    diff: Object.fromEntries(
      fieldNames.map((fieldName) => [fieldName, { before: 1, after: 2 }]),
    ),
  },
});

describe('isPrecaturChatReactionOnlyEvent', () => {
  it('should flag a chat message update that only changed the reactions', () => {
    expect(
      isPrecaturChatReactionOnlyEvent('mensagemChat', diffOf('reacoes')),
    ).toBe(true);
    expect(
      isPrecaturChatReactionOnlyEvent(
        'mensagemChat',
        diffOf('reacoes', 'updatedAt', 'updatedBy'),
      ),
    ).toBe(true);
  });

  it('should keep edits and other objects in the history', () => {
    expect(
      isPrecaturChatReactionOnlyEvent(
        'mensagemChat',
        diffOf('reacoes', 'body'),
      ),
    ).toBe(false);
    expect(
      isPrecaturChatReactionOnlyEvent('mensagemChat', diffOf('body')),
    ).toBe(false);
    expect(
      isPrecaturChatReactionOnlyEvent('mensagemChat', diffOf('updatedAt')),
    ).toBe(false);
    expect(
      isPrecaturChatReactionOnlyEvent('negociacao', diffOf('reacoes')),
    ).toBe(false);
    expect(isPrecaturChatReactionOnlyEvent('mensagemChat', {})).toBe(false);
  });
});
