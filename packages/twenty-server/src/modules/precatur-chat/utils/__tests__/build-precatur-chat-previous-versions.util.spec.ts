import { buildPrecaturChatPreviousVersions } from 'src/modules/precatur-chat/utils/build-precatur-chat-previous-versions.util';

const SENT_AT = '2026-12-09T12:00:00.000Z';
const FIRST_EDIT_AT = '2026-12-09T12:03:00.000Z';

describe('buildPrecaturChatPreviousVersions', () => {
  it('should keep the original text with the time it was sent', () => {
    expect(
      buildPrecaturChatPreviousVersions({
        body: 'texto original',
        createdAt: SENT_AT,
        editedAt: null,
        versoesAnteriores: null,
      }),
    ).toEqual([{ body: 'texto original', writtenAt: SENT_AT }]);
  });

  it('should append each edit after the earlier versions', () => {
    expect(
      buildPrecaturChatPreviousVersions({
        body: 'primeira correção',
        createdAt: SENT_AT,
        editedAt: FIRST_EDIT_AT,
        versoesAnteriores: [{ body: 'texto original', writtenAt: SENT_AT }],
      }),
    ).toEqual([
      { body: 'texto original', writtenAt: SENT_AT },
      { body: 'primeira correção', writtenAt: FIRST_EDIT_AT },
    ]);
  });
});
