import { isDefined } from 'twenty-shared/utils';

type PrecaturChatTransfer = Pick<DataTransfer, 'files' | 'items' | 'types'>;

export type PrecaturChatTransferSource = 'paste' | 'drop';

// Nome que o navegador dá ao print colado (Win+Shift+S, PrintScreen, "Copiar
// imagem"): "image.png", ou nenhum
const GENERIC_PASTED_IMAGE_NAME_PATTERN = /^(image\.[a-z0-9]+)?$/i;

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

// "print-2026-12-14-153012.png" (e "-2", "-3"... para os seguintes da mesma
// mensagem): sem isso a aba Arquivos do registro fica com vários "image.png"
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

const isPastedScreenshot = (file: File) =>
  file.type.startsWith('image/') &&
  GENERIC_PASTED_IMAGE_NAME_PATTERN.test(file.name);

// Pasta arrastada: o Chrome a põe em "files" como um arquivo sem tipo, que não
// sobe. Pelo "items" dá para reconhecer e deixar de fora.
const getDroppedFiles = (transfer: PrecaturChatTransfer): File[] => {
  const items = Array.from(transfer.items ?? []).filter(
    (item) => item.kind === 'file',
  );

  if (items.length === 0) {
    return Array.from(transfer.files ?? []);
  }

  return items
    .filter((item) => item.webkitGetAsEntry?.()?.isDirectory !== true)
    .map((item) => item.getAsFile())
    .filter(isDefined);
};

const getPastedFiles = (transfer: PrecaturChatTransfer): File[] => {
  const files = Array.from(transfer.files ?? []);

  if (files.length > 0) {
    return files;
  }

  // Alguns navegadores só expõem o print colado em "items"
  return Array.from(transfer.items ?? [])
    .filter((item) => item.kind === 'file')
    .map((item) => item.getAsFile())
    .filter(isDefined);
};

// Arquivos de um colar (Ctrl+V) ou de um arrastar-e-soltar. Só o print colado
// ganha nome com data e hora (startIndex: quantos já estão esperando o envio,
// para dois Ctrl+V no mesmo segundo não repetirem o nome); arquivo arrastado
// mantém o nome original, mesmo que se chame "image.png".
export const getPrecaturChatTransferFiles = (
  transfer: PrecaturChatTransfer | null | undefined,
  {
    source,
    now = new Date(),
    startIndex = 0,
  }: {
    source: PrecaturChatTransferSource;
    now?: Date;
    startIndex?: number;
  },
): File[] => {
  if (!isDefined(transfer)) {
    return [];
  }

  if (source === 'drop') {
    return getDroppedFiles(transfer);
  }

  let pastedIndex = startIndex;

  return getPastedFiles(transfer).map((file) => {
    if (!isPastedScreenshot(file)) {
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

// Colar anexa quando a área de transferência traz arquivo e nenhum texto de
// verdade. Com texto (célula do Excel, trecho do Word), cola só o texto: a
// imagem que acompanha não é o que a pessoa quer. Exceção: arquivo copiado no
// Finder (Mac) vem com o próprio nome como texto, e aí vale o arquivo.
export const shouldPastePrecaturChatFiles = ({
  text,
  files,
}: {
  text: string;
  files: Pick<File, 'name'>[];
}) => {
  if (files.length === 0) {
    return false;
  }

  const lines = text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length === 0) {
    return true;
  }

  const fileNames = new Set(files.map((file) => file.name));

  return lines.every((line) => fileNames.has(line));
};

// Arrastando arquivo (não texto nem link): só aí a conversa vira área de soltar
export const isPrecaturChatFileDrag = (
  transfer: Pick<DataTransfer, 'types'> | null | undefined,
) => Array.from(transfer?.types ?? []).includes('Files');
