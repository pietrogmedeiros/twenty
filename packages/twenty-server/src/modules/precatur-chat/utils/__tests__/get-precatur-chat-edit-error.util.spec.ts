import { getPrecaturChatEditError } from 'src/modules/precatur-chat/utils/get-precatur-chat-edit-error.util';

const SENT_AT = new Date('2026-12-09T12:00:00.000Z');
const minutesAfterSending = (minutes: number) =>
  SENT_AT.getTime() + minutes * 60 * 1000;

const message = {
  createdAt: SENT_AT.toISOString(),
  createdBy: { workspaceMemberId: 'member-author' },
};

describe('getPrecaturChatEditError', () => {
  it('should let the author edit within 15 minutes', () => {
    expect(
      getPrecaturChatEditError({
        message,
        workspaceMemberId: 'member-author',
        now: minutesAfterSending(14),
      }),
    ).toBeNull();
  });

  it('should tolerate one minute of clock drift after the window', () => {
    expect(
      getPrecaturChatEditError({
        message,
        workspaceMemberId: 'member-author',
        now: minutesAfterSending(15.5),
      }),
    ).toBeNull();
  });

  it('should refuse the author after the window', () => {
    expect(
      getPrecaturChatEditError({
        message,
        workspaceMemberId: 'member-author',
        now: minutesAfterSending(17),
      }),
    ).toBe('WINDOW_EXPIRED');
  });

  it('should refuse someone who is not the author', () => {
    expect(
      getPrecaturChatEditError({
        message,
        workspaceMemberId: 'member-other',
        now: minutesAfterSending(1),
      }),
    ).toBe('NOT_AUTHOR');
  });

  it('should refuse system messages, which have no author member', () => {
    expect(
      getPrecaturChatEditError({
        message: { ...message, createdBy: { workspaceMemberId: null } },
        workspaceMemberId: 'member-author',
        now: minutesAfterSending(1),
      }),
    ).toBe('NOT_AUTHOR');
  });
});
