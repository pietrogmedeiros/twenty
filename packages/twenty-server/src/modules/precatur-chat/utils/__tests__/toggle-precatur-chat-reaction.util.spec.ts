import {
  isPrecaturChatReactionEmoji,
  normalizePrecaturChatReactions,
  togglePrecaturChatReaction,
} from 'src/modules/precatur-chat/utils/toggle-precatur-chat-reaction.util';

const ANA = 'aaaaaaaa-0000-4000-8000-000000000001';
const BRUNO = 'bbbbbbbb-0000-4000-8000-000000000002';

describe('isPrecaturChatReactionEmoji', () => {
  it('should accept only the fixed list', () => {
    expect(isPrecaturChatReactionEmoji('👍')).toBe(true);
    expect(isPrecaturChatReactionEmoji('❤️')).toBe(true);
    expect(isPrecaturChatReactionEmoji('💩')).toBe(false);
    expect(isPrecaturChatReactionEmoji('__proto__')).toBe(false);
    expect(isPrecaturChatReactionEmoji(undefined)).toBe(false);
  });
});

describe('normalizePrecaturChatReactions', () => {
  it('should drop unknown emojis, repeated and invalid ids and empty lists', () => {
    expect(
      normalizePrecaturChatReactions({
        '😂': [ANA],
        '👍': [ANA, ANA, 3, '', BRUNO],
        '💩': [ANA],
        '🙏': [],
        '😮': 'not-a-list',
      }),
    ).toEqual({ '👍': [ANA, BRUNO], '😂': [ANA] });
  });

  it('should answer empty for anything that is not an object', () => {
    expect(normalizePrecaturChatReactions(null)).toEqual({});
    expect(normalizePrecaturChatReactions(['👍'])).toEqual({});
    expect(normalizePrecaturChatReactions('👍')).toEqual({});
  });

  it('should keep the order of the list', () => {
    expect(
      Object.keys(normalizePrecaturChatReactions({ '🙏': [ANA], '👍': [ANA] })),
    ).toEqual(['👍', '🙏']);
  });
});

describe('togglePrecaturChatReaction', () => {
  it('should add the reaction of the person', () => {
    expect(togglePrecaturChatReaction(null, '👍', ANA)).toEqual({
      '👍': [ANA],
    });
    expect(togglePrecaturChatReaction({ '👍': [BRUNO] }, '👍', ANA)).toEqual({
      '👍': [BRUNO, ANA],
    });
  });

  it('should remove the reaction when the person already reacted (case insensitive id)', () => {
    expect(
      togglePrecaturChatReaction(
        { '👍': [ANA, BRUNO], '❤️': [ANA] },
        '👍',
        ANA.toUpperCase(),
      ),
    ).toEqual({ '👍': [BRUNO], '❤️': [ANA] });
  });

  it('should drop the emoji when the last person removes it', () => {
    expect(togglePrecaturChatReaction({ '😢': [ANA] }, '😢', ANA)).toEqual({});
  });

  it('should keep the other reactions of the same person', () => {
    expect(togglePrecaturChatReaction({ '❤️': [ANA] }, '👍', ANA)).toEqual({
      '👍': [ANA],
      '❤️': [ANA],
    });
  });
});
