import {
  buildPrecaturChatPastedFileName,
  getPrecaturChatTransferFiles,
  isPrecaturChatFileDrag,
} from '@/precatur-chat/utils/getPrecaturChatTransferFiles';

const NOW = new Date(2026, 11, 14, 15, 30, 12);

const buildTransfer = ({
  files = [],
  items = [],
  types = ['Files'],
}: {
  files?: File[];
  items?: { kind: string; getAsFile: () => File | null }[];
  types?: string[];
}) =>
  ({
    files,
    items,
    types,
  }) as unknown as DataTransfer;

describe('buildPrecaturChatPastedFileName', () => {
  it('usa data e hora e a extensão do tipo', () => {
    expect(
      buildPrecaturChatPastedFileName({ name: '', type: 'image/png' }, NOW),
    ).toBe('print-2026-12-14-153012.png');
    expect(
      buildPrecaturChatPastedFileName({ name: '', type: 'image/jpeg' }, NOW),
    ).toBe('print-2026-12-14-153012.jpg');
  });

  it('numera a partir do segundo', () => {
    expect(
      buildPrecaturChatPastedFileName(
        { name: 'image.png', type: 'image/png' },
        NOW,
        1,
      ),
    ).toBe('print-2026-12-14-153012-2.png');
  });
});

describe('getPrecaturChatTransferFiles', () => {
  it('renomeia o print colado e mantém arquivo com nome próprio', () => {
    const pasted = new File(['a'], 'image.png', { type: 'image/png' });
    const document = new File(['b'], 'Procuração.pdf', {
      type: 'application/pdf',
    });

    const files = getPrecaturChatTransferFiles(
      buildTransfer({ files: [pasted, document] }),
      NOW,
    );

    expect(files.map((file) => file.name)).toEqual([
      'print-2026-12-14-153012.png',
      'Procuração.pdf',
    ]);
    expect(files[0].type).toBe('image/png');
    expect(files[1]).toBe(document);
  });

  it('lê o print pelos items quando files vem vazio', () => {
    const pasted = new File(['a'], '', { type: 'image/png' });

    const files = getPrecaturChatTransferFiles(
      buildTransfer({
        items: [
          { kind: 'string', getAsFile: () => null },
          { kind: 'file', getAsFile: () => pasted },
        ],
      }),
      NOW,
    );

    expect(files.map((file) => file.name)).toEqual([
      'print-2026-12-14-153012.png',
    ]);
  });

  it('sem transferência ou sem arquivo devolve lista vazia', () => {
    expect(getPrecaturChatTransferFiles(null, NOW)).toEqual([]);
    expect(
      getPrecaturChatTransferFiles(buildTransfer({ types: ['text/plain'] })),
    ).toEqual([]);
  });
});

describe('isPrecaturChatFileDrag', () => {
  it('só considera arrastar arquivo', () => {
    expect(isPrecaturChatFileDrag(buildTransfer({ types: ['Files'] }))).toBe(
      true,
    );
    expect(
      isPrecaturChatFileDrag(buildTransfer({ types: ['text/uri-list'] })),
    ).toBe(false);
    expect(isPrecaturChatFileDrag(null)).toBe(false);
  });
});
