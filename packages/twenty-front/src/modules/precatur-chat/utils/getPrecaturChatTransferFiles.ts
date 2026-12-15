import { isDefined } from 'twenty-shared/utils';

type PrecaturChatTransfer = Pick<DataTransfer, 'files' | 'items' | 'types'>;

// Nome que o navegador dá ao print colado (Win+Shift+S, PrintScreen, "Copiar
// imagem"): "image.png", ou nenhum
const GENERIC_PASTED_FILE_NAME_PATTERN = /^(image\.[a-z0-9]+)?$/i;

const EXTENSION_BY_MIME_TYPE: Record<string, string> = {
  'image/jpeg': 'jpg',
  'image/svg+xml': 'svg',
};

const padTwoDigits = (value: number) => String(value).padStart(2, '0');

const getExtension = (file: Pick<File, 'name' | 'type'>) => {
  const fromName = /\.([a-z0-9]+)$/i.exec(file.name)?.[1];

  if (isDefined(fromName)) {
    return fromName.toLowerCase();
  }

  return (
    EXTENSION_BY_MIME_TYPE[file.type] ??
    (/^[a-z]+\/([a-z0-9]+)$/i.exec(file.type)?.[1] ?? 'png').toLowerCase()
  );
};

// "print-2026-12-14-153012.png" (e "-2", "-3"... quando vêm vários juntos):
// sem isso a aba Arquivos do registro fica com vários "image.png" iguais
export const buildPrecaturChatPastedFileName = (
  file: Pick<File, 'name' | 'type'>,
  date: Date,
  index = 0,
) => {
  const stamp = [
    date.getFullYear(),
    padTwoDigits(date.getMonth() + 1),
    padTwoDigits(date.getDate()),
  ].join('-');
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()]
    .map(padTwoDigits)
    .join('');
  const suffix = index > 0 ? `-${index + 1}` : '';

  return `print-${stamp}-${time}${suffix}.${getExtension(file)}`;
};

// Arquivos de um colar (Ctrl+V) ou de um arrastar-e-soltar. Print colado
// ganha nome com data e hora; os demais mantêm o nome original.
export const getPrecaturChatTransferFiles = (
  transfer: PrecaturChatTransfer | null | undefined,
  now: Date = new Date(),
): File[] => {
  if (!isDefined(transfer)) {
    return [];
  }

  let files = Array.from(transfer.files ?? []);

  // Alguns navegadores só expõem o print colado em "items"
  if (files.length === 0 && isDefined(transfer.items)) {
    files = Array.from(transfer.items)
      .filter((item) => item.kind === 'file')
      .map((item) => item.getAsFile())
      .filter(isDefined);
  }

  let pastedIndex = 0;

  return files.map((file) => {
    if (!GENERIC_PASTED_FILE_NAME_PATTERN.test(file.name)) {
      return file;
    }

    const name = buildPrecaturChatPastedFileName(file, now, pastedIndex);

    pastedIndex += 1;

    return new File([file], name, {
      type: file.type,
      lastModified: file.lastModified,
    });
  });
};

// Arrastando arquivo (não texto nem link): só aí a conversa vira área de soltar
export const isPrecaturChatFileDrag = (
  transfer: Pick<DataTransfer, 'types'> | null | undefined,
) => Array.from(transfer?.types ?? []).includes('Files');
