import {
  buildPrecaturChatPastedFileName,
  getPrecaturChatTransferFiles,
  isPrecaturChatFileDrag,
  shouldPastePrecaturChatFiles,
} from '@/precatur-chat/utils/getPrecaturChatTransferFiles';

const NOW = new Date(2026, 11, 14, 15, 30, 12);

type FakeItem = {
  kind: string;
  getAsFile: () => File | null;
  webkitGetAsEntry?: () => { isDirectory: boolean } | null;
};

const buildTransfer = ({
  files = [],
  items = [],
  types = ['Files'],
}: {
  files?: File[];
  items?: FakeItem[];
  types?: string[];
}) =>
  ({
    files,
    items,
    types,
  }) as unknown as DataTransfer;

const fileItem = (file: File, isDirectory = false): FakeItem => ({
  kind: 'file',
  getAsFile: () => file,
  webkitGetAsEntry: () => ({ isDirectory }),
});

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

describe('getPrecaturChatTransferFiles (colar)', () => {
  it('renomeia o print colado e mantém arquivo com nome próprio', () => {
    const pasted = new File(['a'], 'image.png', { type: 'image/png' });
    const document = new File(['b'], 'Procuração.pdf', {
      type: 'application/pdf',
    });

    const files = getPrecaturChatTransferFiles(
      buildTransfer({ files: [pasted, document] }),
      { source: 'paste', now: NOW },
    );

    expect(files.map((file) => file.name)).toEqual([
      'print-2026-12-14-153012.png',
      'Procuração.pdf',
    ]);
    expect(files[0].type).toBe('image/png');
    expect(files[1]).toBe(document);
  });

  it('não renomeia "image.pdf" (não é imagem)', () => {
    const document = new File(['b'], 'image.pdf', { type: 'application/pdf' });

    expect(
      getPrecaturChatTransferFiles(buildTransfer({ files: [document] }), {
        source: 'paste',
        now: NOW,
      })[0],
    ).toBe(document);
  });

  it('continua a numeração dos que já esperam o envio', () => {
    const pasted = new File(['a'], 'image.png', { type: 'image/png' });

    const files = getPrecaturChatTransferFiles(
      buildTransfer({ files: [pasted] }),
      { source: 'paste', now: NOW, startIndex: 1 },
    );

    expect(files[0].name).toBe('print-2026-12-14-153012-2.png');
  });

  it('lê o print pelos items quando files vem vazio', () => {
    const pasted = new File(['a'], '', { type: 'image/png' });

    const files = getPrecaturChatTransferFiles(
      buildTransfer({
        items: [{ kind: 'string', getAsFile: () => null }, fileItem(pasted)],
      }),
      { source: 'paste', now: NOW },
    );

    expect(files.map((file) => file.name)).toEqual([
      'print-2026-12-14-153012.png',
    ]);
  });

  it('sem transferência ou sem arquivo devolve lista vazia', () => {
    expect(getPrecaturChatTransferFiles(null, { source: 'paste' })).toEqual([]);
    expect(
      getPrecaturChatTransferFiles(buildTransfer({ types: ['text/plain'] }), {
        source: 'paste',
      }),
    ).toEqual([]);
  });
});

describe('getPrecaturChatTransferFiles (arrastar)', () => {
  it('mantém o nome original, mesmo "image.png"', () => {
    const image = new File(['a'], 'image.png', { type: 'image/png' });

    expect(
      getPrecaturChatTransferFiles(
        buildTransfer({ files: [image], items: [fileItem(image)] }),
        { source: 'drop', now: NOW },
      ),
    ).toEqual([image]);
  });

  it('deixa pasta de fora', () => {
    const folder = new File([], 'Documentos', { type: '' });
    const document = new File(['b'], 'RG.pdf', { type: 'application/pdf' });

    expect(
      getPrecaturChatTransferFiles(
        buildTransfer({
          files: [folder, document],
          items: [fileItem(folder, true), fileItem(document)],
        }),
        { source: 'drop' },
      ),
    ).toEqual([document]);
  });

  it('sem items usa files', () => {
    const document = new File(['b'], 'RG.pdf', { type: 'application/pdf' });

    expect(
      getPrecaturChatTransferFiles(buildTransfer({ files: [document] }), {
        source: 'drop',
      }),
    ).toEqual([document]);
  });
});

describe('shouldPastePrecaturChatFiles', () => {
  const print = { name: 'print-2026-12-14-153012.png' };

  it('anexa quando não há texto', () => {
    expect(shouldPastePrecaturChatFiles({ text: '', files: [print] })).toBe(
      true,
    );
    expect(shouldPastePrecaturChatFiles({ text: ' \n', files: [print] })).toBe(
      true,
    );
  });

  it('com texto de verdade cola só o texto', () => {
    expect(
      shouldPastePrecaturChatFiles({ text: '123,45\t678', files: [print] }),
    ).toBe(false);
  });

  it('arquivo do Finder (texto = nome do arquivo) anexa', () => {
    expect(
      shouldPastePrecaturChatFiles({
        text: 'RG.pdf\nCPF.pdf',
        files: [{ name: 'RG.pdf' }, { name: 'CPF.pdf' }],
      }),
    ).toBe(true);
  });

  it('sem arquivo não anexa', () => {
    expect(shouldPastePrecaturChatFiles({ text: '', files: [] })).toBe(false);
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
