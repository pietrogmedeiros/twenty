import {
  buildPrecaturChatReplySnapshot,
  isSamePrecaturChatThread,
} from 'src/modules/precatur-chat/utils/build-precatur-chat-reply-forward.util';

describe('buildPrecaturChatReplySnapshot', () => {
  it('should cut long texts and name system messages', () => {
    const snapshot = buildPrecaturChatReplySnapshot({
      id: 'm1',
      body: 'a'.repeat(400),
      createdBy: { workspaceMemberId: null, name: '' },
    });

    expect(snapshot.texto).toHaveLength(301);
    expect(snapshot.texto.endsWith('…')).toBe(true);
    expect(snapshot.autorNome).toBe('Sistema');
    expect(snapshot.temAnexo).toBe(false);
    expect(snapshot.criadaEm).toBeNull();
  });
});

describe('isSamePrecaturChatThread', () => {
  const message = {
    targetObjectNameSingular: 'negociacao',
    targetRecordId: 'deal-1',
  };

  it('should match only the same record', () => {
    expect(isSamePrecaturChatThread(message, { ...message })).toBe(true);
    expect(
      isSamePrecaturChatThread(message, {
        ...message,
        targetRecordId: 'deal-2',
      }),
    ).toBe(false);
    expect(
      isSamePrecaturChatThread(
        { targetObjectNameSingular: null, targetRecordId: null },
        { targetObjectNameSingular: null, targetRecordId: null },
      ),
    ).toBe(false);
  });
});
