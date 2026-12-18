import { type PrecaturNotification } from '@/precatur-notifications/types/PrecaturNotification';
import { claimPrecaturNotificationsToAlert } from '@/precatur-notifications/utils/claimPrecaturNotificationsToAlert';
import { isSafePrecaturNotificationPath } from '@/precatur-notifications/utils/isSafePrecaturNotificationPath';
import {
  hasOtherVisiblePrecaturNotificationTab,
  writePrecaturNotificationVisibleTabHeartbeat,
} from '@/precatur-notifications/utils/precaturNotificationVisibleTabHeartbeat';
import { parsePrecaturNotificationAlertPreferences } from '@/precatur-notifications/utils/parsePrecaturNotificationAlertPreferences';
import { selectPrecaturNotificationsToAlert } from '@/precatur-notifications/utils/selectPrecaturNotificationsToAlert';
import { summarizePrecaturNotificationTitles } from '@/precatur-notifications/utils/summarizePrecaturNotificationTitles';
import { truncatePrecaturNotificationText } from '@/precatur-notifications/utils/truncatePrecaturNotificationText';

const NOW_IN_MS = Date.parse('2026-12-17T15:00:00.000Z');

const buildNotification = (
  overrides: Partial<PrecaturNotification> & { id: string },
): PrecaturNotification => ({
  titulo: 'Carlos Lima mencionou você',
  tipo: 'MENCAO',
  texto: 'confere o ofício',
  caminho: '/chats?conversa=negociacao:1',
  autorNome: 'Carlos Lima',
  lidaEm: null,
  createdAt: '2026-12-17T14:59:00.000Z',
  ...overrides,
});

describe('selectPrecaturNotificationsToAlert', () => {
  it('should alert only recent unread notifications not alerted yet', () => {
    const result = selectPrecaturNotificationsToAlert({
      notifications: [
        buildNotification({ id: 'nova' }),
        buildNotification({ id: 'lida', lidaEm: '2026-12-17T14:59:30.000Z' }),
        buildNotification({ id: 'ja-avisada' }),
        buildNotification({
          id: 'antiga',
          createdAt: '2026-12-17T14:40:00.000Z',
        }),
        buildNotification({ id: 'data-ruim', createdAt: 'ontem' }),
      ],
      alertedIds: new Set(['ja-avisada']),
      nowInMs: NOW_IN_MS,
    });

    expect(result.map(({ id }) => id)).toEqual(['nova']);
  });

  it('should keep notifications from a server clock ahead and sort oldest first', () => {
    const result = selectPrecaturNotificationsToAlert({
      notifications: [
        buildNotification({
          id: 'futuro',
          createdAt: '2026-12-17T15:03:00.000Z',
        }),
        buildNotification({
          id: 'antes',
          createdAt: '2026-12-17T14:50:00.000Z',
        }),
      ],
      alertedIds: new Set(),
      nowInMs: NOW_IN_MS,
    });

    expect(result.map(({ id }) => id)).toEqual(['antes', 'futuro']);
  });
});

describe('claimPrecaturNotificationsToAlert', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('should alert each notification only once, across calls (tabs)', async () => {
    const notifications = [buildNotification({ id: 'a' })];

    const firstClaim = await claimPrecaturNotificationsToAlert({
      workspaceMemberId: 'membro-1',
      notifications,
      nowInMs: NOW_IN_MS,
    });
    const secondClaim = await claimPrecaturNotificationsToAlert({
      workspaceMemberId: 'membro-1',
      notifications,
      nowInMs: NOW_IN_MS,
    });

    expect(firstClaim.map(({ id }) => id)).toEqual(['a']);
    expect(secondClaim).toEqual([]);
    expect(
      JSON.parse(
        window.localStorage.getItem(
          'precaturNotificationAlertedIds:membro-1',
        ) ?? '[]',
      ),
    ).toEqual(['a']);
  });

  it('should ignore a corrupted stored list', async () => {
    window.localStorage.setItem(
      'precaturNotificationAlertedIds:membro-2',
      '{"nao":"lista"}',
    );

    const claim = await claimPrecaturNotificationsToAlert({
      workspaceMemberId: 'membro-2',
      notifications: [buildNotification({ id: 'b' })],
      nowInMs: NOW_IN_MS,
    });

    expect(claim.map(({ id }) => id)).toEqual(['b']);
  });
});

describe('isSafePrecaturNotificationPath', () => {
  it('should accept only internal CRM paths', () => {
    expect(isSafePrecaturNotificationPath('/object/negociacao/1')).toBe(true);
    expect(isSafePrecaturNotificationPath('//site.com')).toBe(false);
    expect(isSafePrecaturNotificationPath('/\\site.com')).toBe(false);
    expect(isSafePrecaturNotificationPath('https://site.com')).toBe(false);
    expect(isSafePrecaturNotificationPath(null)).toBe(false);
    expect(isSafePrecaturNotificationPath('/\t/site.com')).toBe(false);
    expect(isSafePrecaturNotificationPath('/\n/site.com')).toBe(false);
    expect(
      isSafePrecaturNotificationPath(
        '/chats?conversa=negociacao%3A1&mensagem=2',
      ),
    ).toBe(true);
  });
});

describe('truncatePrecaturNotificationText', () => {
  it('should keep one line and cut long texts', () => {
    expect(truncatePrecaturNotificationText('linha 1\n\nlinha 2')).toBe(
      'linha 1 linha 2',
    );
    expect(truncatePrecaturNotificationText(null)).toBe('');
    expect(truncatePrecaturNotificationText('a'.repeat(300))).toHaveLength(160);
  });
});

describe('summarizePrecaturNotificationTitles', () => {
  it('should merge equal titles with a count, newest first', () => {
    expect(
      summarizePrecaturNotificationTitles(
        [
          buildNotification({ id: '1', titulo: 'Ana mencionou você' }),
          buildNotification({ id: '2', titulo: 'Tarefa atrasada' }),
          buildNotification({ id: '3', titulo: 'Ana mencionou você' }),
          buildNotification({
            id: '4',
            titulo: 'Bruno respondeu sua mensagem',
          }),
        ],
        2,
      ),
    ).toEqual(['Bruno respondeu sua mensagem', 'Ana mencionou você (2)']);
  });
});

describe('hidden tab grace (minAgeInMs)', () => {
  it('should leave just-arrived notifications to the visible tab', () => {
    const result = selectPrecaturNotificationsToAlert({
      notifications: [
        buildNotification({
          id: 'recem',
          createdAt: '2026-12-17T14:59:50.000Z',
        }),
        buildNotification({
          id: 'minuto',
          createdAt: '2026-12-17T14:59:00.000Z',
        }),
        buildNotification({
          id: 'futuro',
          createdAt: '2026-12-17T15:02:00.000Z',
        }),
      ],
      alertedIds: new Set(),
      nowInMs: NOW_IN_MS,
      minAgeInMs: 45 * 1000,
    });

    expect(result.map(({ id }) => id)).toEqual(['minuto']);
  });
});

describe('parsePrecaturNotificationAlertPreferences', () => {
  it('should fall back to sound on and pop-up off for anything invalid', () => {
    const defaults = { isSoundEnabled: true, isDesktopEnabled: false };

    expect(parsePrecaturNotificationAlertPreferences(null)).toEqual(defaults);
    expect(parsePrecaturNotificationAlertPreferences('x')).toEqual(defaults);
    expect(
      parsePrecaturNotificationAlertPreferences({ isDesktopEnabled: 'sim' }),
    ).toEqual(defaults);
    expect(
      parsePrecaturNotificationAlertPreferences({
        isSoundEnabled: false,
        isDesktopEnabled: true,
      }),
    ).toEqual({ isSoundEnabled: false, isDesktopEnabled: true });
  });
});

describe('visible tab heartbeat', () => {
  const heartbeatKey = 'precaturNotificationVisibleTabAt:membro-3';

  beforeEach(() => {
    window.localStorage.clear();
  });

  it('should not count the own tab as another visible tab', () => {
    writePrecaturNotificationVisibleTabHeartbeat('membro-3', NOW_IN_MS);

    expect(hasOtherVisiblePrecaturNotificationTab('membro-3', NOW_IN_MS)).toBe(
      false,
    );
  });

  it('should count only a fresh heartbeat from another tab', () => {
    window.localStorage.setItem(
      heartbeatKey,
      JSON.stringify({ tabId: 'outra-aba', at: NOW_IN_MS - 10 * 1000 }),
    );
    expect(hasOtherVisiblePrecaturNotificationTab('membro-3', NOW_IN_MS)).toBe(
      true,
    );

    window.localStorage.setItem(
      heartbeatKey,
      JSON.stringify({ tabId: 'outra-aba', at: NOW_IN_MS - 60 * 1000 }),
    );
    expect(hasOtherVisiblePrecaturNotificationTab('membro-3', NOW_IN_MS)).toBe(
      false,
    );
  });

  it('should ignore garbage', () => {
    window.localStorage.setItem(heartbeatKey, 'null');
    expect(hasOtherVisiblePrecaturNotificationTab('membro-3', NOW_IN_MS)).toBe(
      false,
    );
    window.localStorage.setItem(heartbeatKey, '{quebrado');
    expect(hasOtherVisiblePrecaturNotificationTab('membro-3', NOW_IN_MS)).toBe(
      false,
    );
  });
});
