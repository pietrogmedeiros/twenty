import { getPrecaturContactDateChanges } from 'src/modules/precatur-contact-date/utils/get-precatur-contact-date-changes.util';

const NOW = new Date('2026-12-14T15:00:00.000Z');
const UPDATED_AT = '2026-12-14T14:59:58.000Z';

const updateEvent = (
  before: Record<string, unknown>,
  after: Record<string, unknown>,
  workspaceMemberId?: string,
) => ({
  workspaceMemberId,
  properties: {
    before: { id: 'deal', ...before },
    after: { id: 'deal', updatedAt: UPDATED_AT, ...after },
    diff: Object.fromEntries(
      Object.keys(after)
        .filter((key) => before[key] !== after[key])
        .map((key) => [key, { before: before[key], after: after[key] }]),
    ),
  },
});

describe('getPrecaturContactDateChanges', () => {
  it('should stamp the moment of the change when checked without a date', () => {
    expect(
      getPrecaturContactDateChanges(
        [
          updateEvent(
            { contatoRealizado: false, dataContato: null },
            { contatoRealizado: true, dataContato: null },
            'ana-id',
          ),
        ],
        NOW,
      ),
    ).toEqual([
      {
        recordId: 'deal',
        actorMemberId: 'ana-id',
        action: 'stamp',
        at: new Date(UPDATED_AT),
      },
    ]);
  });

  it('should keep a date typed by hand before or in the same edit', () => {
    expect(
      getPrecaturContactDateChanges(
        [
          updateEvent(
            { contatoRealizado: false, dataContato: null },
            { contatoRealizado: true, dataContato: '2026-12-13T12:00:00Z' },
          ),
          updateEvent(
            { contatoRealizado: false, dataContato: '2026-12-10T12:00:00Z' },
            { contatoRealizado: true, dataContato: '2026-12-10T12:00:00Z' },
          ),
        ],
        NOW,
      ),
    ).toEqual([]);
  });

  it('should clear the date when unchecked', () => {
    expect(
      getPrecaturContactDateChanges(
        [
          updateEvent(
            { contatoRealizado: true, dataContato: '2026-12-10T12:00:00Z' },
            { contatoRealizado: false, dataContato: '2026-12-10T12:00:00Z' },
          ),
        ],
        NOW,
      ),
    ).toEqual([expect.objectContaining({ recordId: 'deal', action: 'clear' })]);
  });

  it('should keep a date set in the same edit that unchecks', () => {
    expect(
      getPrecaturContactDateChanges(
        [
          updateEvent(
            { contatoRealizado: true, dataContato: null },
            { contatoRealizado: false, dataContato: '2026-12-10T12:00:00Z' },
          ),
        ],
        NOW,
      ),
    ).toEqual([]);
  });

  it('should ignore edits that do not touch the checkbox', () => {
    expect(
      getPrecaturContactDateChanges(
        [
          updateEvent(
            { contatoRealizado: true, dataContato: null, name: 'A' },
            { contatoRealizado: true, dataContato: null, name: 'B' },
          ),
          updateEvent(
            { contatoRealizado: true, dataContato: '2026-12-10T12:00:00Z' },
            { contatoRealizado: true, dataContato: null },
          ),
        ],
        NOW,
      ),
    ).toEqual([]);
  });

  it('should stamp deals created already checked', () => {
    expect(
      getPrecaturContactDateChanges(
        [
          {
            properties: {
              after: { id: 'new', contatoRealizado: true, dataContato: null },
            },
          },
          {
            properties: {
              after: { id: 'other', contatoRealizado: false },
            },
          },
        ],
        NOW,
      ),
    ).toEqual([
      expect.objectContaining({ recordId: 'new', action: 'stamp', at: NOW }),
    ]);
  });
});
