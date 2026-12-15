import { getPrecaturChatReactionSummaries } from '@/precatur-chat/utils/getPrecaturChatReactionSummaries';

const ME = 'member-me';
const ANA = 'member-ana';
const BRUNO = 'member-bruno';

const names: Record<string, string> = { [ANA]: 'Ana', [BRUNO]: 'Bruno' };
const getMemberName = (memberId: string) => names[memberId] ?? 'Alguém';

describe('getPrecaturChatReactionSummaries', () => {
  it('should list the chips in the fixed order with count and names', () => {
    expect(
      getPrecaturChatReactionSummaries({
        reactions: { '🙏': [ANA], '👍': [ANA, ME, BRUNO] },
        currentWorkspaceMemberId: ME,
        getMemberName,
      }),
    ).toEqual([
      { emoji: '👍', count: 3, isMine: true, names: ['Você', 'Ana', 'Bruno'] },
      { emoji: '🙏', count: 1, isMine: false, names: ['Ana'] },
    ]);
  });

  it('should hide empty and unknown reactions', () => {
    expect(
      getPrecaturChatReactionSummaries({
        reactions: { '👍': [], '💩': [ANA] },
        currentWorkspaceMemberId: ME,
        getMemberName,
      }),
    ).toEqual([]);
    expect(
      getPrecaturChatReactionSummaries({
        reactions: null,
        currentWorkspaceMemberId: ME,
        getMemberName,
      }),
    ).toEqual([]);
  });

  it('should count a repeated id once and name people who left as "Alguém"', () => {
    expect(
      getPrecaturChatReactionSummaries({
        reactions: { '❤️': ['member-gone', 'member-gone'] },
        currentWorkspaceMemberId: ME,
        getMemberName,
      }),
    ).toEqual([{ emoji: '❤️', count: 1, isMine: false, names: ['Alguém'] }]);
  });

  it('should ignore malformed stored values instead of breaking', () => {
    for (const reactions of [
      { '👍': 5 },
      [null],
      'abc',
      42,
      { '👍': [null, 7, '', ANA.toUpperCase(), ANA] },
    ]) {
      expect(() =>
        getPrecaturChatReactionSummaries({
          reactions,
          currentWorkspaceMemberId: ME,
          getMemberName,
        }),
      ).not.toThrow();
    }

    expect(
      getPrecaturChatReactionSummaries({
        reactions: { '👍': [null, 7, '', ANA.toUpperCase(), ANA] },
        currentWorkspaceMemberId: ME,
        getMemberName,
      }),
    ).toEqual([{ emoji: '👍', count: 1, isMine: false, names: ['Ana'] }]);
  });
});
