import {
  buildPrecaturChatMessagePath,
  parsePrecaturChatThreadKey,
} from '@/precatur-chat/utils/buildPrecaturChatMessageUrl';

describe('buildPrecaturChatMessagePath', () => {
  it('should point to the conversation and the message', () => {
    expect(
      buildPrecaturChatMessagePath({
        id: 'message-1',
        targetObjectNameSingular: 'negociacao',
        targetRecordId: 'deal-1',
      }),
    ).toBe('/chats?conversa=negociacao%3Adeal-1&mensagem=message-1');
  });

  it('should not build a link for a message without conversation', () => {
    expect(
      buildPrecaturChatMessagePath({
        id: 'message-1',
        targetObjectNameSingular: null,
        targetRecordId: 'deal-1',
      }),
    ).toBeNull();
  });
});

describe('parsePrecaturChatThreadKey', () => {
  it('should read the conversation of a link', () => {
    expect(parsePrecaturChatThreadKey('negociacao:deal-1')).toEqual({
      targetObjectNameSingular: 'negociacao',
      targetRecordId: 'deal-1',
    });
  });

  it('should refuse broken keys', () => {
    expect(parsePrecaturChatThreadKey(null)).toBeNull();
    expect(parsePrecaturChatThreadKey('negociacao')).toBeNull();
    expect(parsePrecaturChatThreadKey(':deal-1')).toBeNull();
    expect(parsePrecaturChatThreadKey('negociacao:')).toBeNull();
  });
});
