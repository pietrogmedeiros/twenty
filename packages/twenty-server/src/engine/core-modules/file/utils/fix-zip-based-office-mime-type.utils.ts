// Precatur: .docx, .xlsx, .pptx e os formatos ODF são arquivos zip por dentro.
// O detector por conteúdo (file-type) só reconhece o Office quando acha as
// partes esperadas no começo do zip; documentos gerados por alguns programas
// (geradores de minuta, exportações) saíam como "application/zip", e o
// navegador baixava um .zip no lugar do documento (a pré-visualização também
// não abria). Para esses formatos, um zip genérico com a extensão certa vale
// como o tipo do Office. Os dois tipos são servidos como "attachment", então a
// troca não muda nada em segurança.
const ZIP_BASED_OFFICE_MIME_TYPE_BY_EXTENSION: Record<string, string> = {
  docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  docm: 'application/vnd.ms-word.document.macroenabled.12',
  dotx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.template',
  xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  xlsm: 'application/vnd.ms-excel.sheet.macroenabled.12',
  xltx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.template',
  pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
  ppsx: 'application/vnd.openxmlformats-officedocument.presentationml.slideshow',
  potx: 'application/vnd.openxmlformats-officedocument.presentationml.template',
  odt: 'application/vnd.oasis.opendocument.text',
  ods: 'application/vnd.oasis.opendocument.spreadsheet',
  odp: 'application/vnd.oasis.opendocument.presentation',
};

const GENERIC_ZIP_MIME_TYPES = new Set([
  'application/zip',
  'application/x-zip-compressed',
]);

const getLowerCaseExtension = (filename: string): string => {
  const lastSegment = filename.split('/').pop() ?? '';
  const parts = lastSegment.split('.');

  return parts.length > 1 ? (parts.pop() ?? '').toLowerCase() : '';
};

export const getZipBasedOfficeMimeType = (filename: string) =>
  ZIP_BASED_OFFICE_MIME_TYPE_BY_EXTENSION[getLowerCaseExtension(filename)];

// Tipo corrigido para servir/gravar o arquivo. "filename" pode ser o nome
// original ou o caminho guardado (".../<id>.docx"): só a extensão importa.
export const fixZipBasedOfficeMimeType = ({
  mimeType,
  filename,
}: {
  mimeType: string;
  filename: string;
}): string => {
  if (!GENERIC_ZIP_MIME_TYPES.has(mimeType)) {
    return mimeType;
  }

  return getZipBasedOfficeMimeType(filename) ?? mimeType;
};
