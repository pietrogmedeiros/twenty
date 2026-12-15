import { msg } from '@lingui/core/macro';
import { isNonEmptyString } from '@sniptt/guards';
import { FileTypeParser, supportedMimeTypes } from 'file-type';
import { lookup } from 'mrmime';
import { isDefined } from 'twenty-shared/utils';

import {
  FileStorageException,
  FileStorageExceptionCode,
} from 'src/engine/core-modules/file-storage/interfaces/file-storage-exception';

import { detectPdf } from '@file-type/pdf';
import { TWENTY_MIME_POLICY } from 'src/engine/core-modules/file/constants/twenty-mime-policy.constant';
import { buildFileInfo } from 'src/engine/core-modules/file/utils/build-file-info.utils';
import { fixZipBasedOfficeMimeType } from 'src/engine/core-modules/file/utils/fix-zip-based-office-mime-type.utils';

const fileTypeParser = new FileTypeParser({
  customDetectors: [detectPdf],
});

// Alguns PDFs válidos (metadados XMP malformados, ou bytes em branco antes do
// cabeçalho) fazem o detector de PDF lançar erro ou não reconhecer o arquivo;
// os leitores de PDF abrem normalmente, então aceitamos pelo cabeçalho %PDF-.
const PDF_HEADER_SEARCH_BYTE_COUNT = 1024;

const hasPdfHeader = (file: Buffer) =>
  file.subarray(0, PDF_HEADER_SEARCH_BYTE_COUNT).includes('%PDF-');

const detectFileType = async (file: Buffer) => {
  try {
    return await fileTypeParser.fromBuffer(file);
  } catch {
    return hasPdfHeader(file)
      ? { ext: 'pdf', mime: 'application/pdf' }
      : undefined;
  }
};

export const extractFileInfoOrThrow = async ({
  file,
  filename,
}: {
  file: Buffer;
  filename: string;
}) => {
  const { ext: declaredExt } = buildFileInfo(filename);

  const { ext: detectedExt, mime: detectedMime } =
    (await detectFileType(file)) ?? {};

  if (isDefined(detectedExt) && isDefined(detectedMime)) {
    // .docx/.xlsx/.pptx que o detector só reconhece como zip genérico
    const fixedMimeType = fixZipBasedOfficeMimeType({
      mimeType: detectedMime,
      filename,
    });

    if (fixedMimeType !== detectedMime) {
      return { mimeType: fixedMimeType, ext: declaredExt.toLowerCase() };
    }

    return {
      mimeType: detectedMime,
      ext: detectedExt,
    };
  }

  const ext = declaredExt;

  if (ext === 'pdf' && hasPdfHeader(file)) {
    return { mimeType: 'application/pdf', ext };
  }

  let mimeType: string = 'application/octet-stream';

  if (isNonEmptyString(ext)) {
    // Twenty policy wins over the ext-based fallback for the (small) set of
    // extensions where mrmime's IANA mapping collides with a developer-tooling
    // convention. This branch is only reached when file-type's magic-byte
    // sniff returned nothing — when the bytes actually match (e.g. a real
    // MPEG-TS video at foo.ts), we already returned above.
    //
    // For .ts/.tsx the policy is also load-bearing for correctness: without
    // it, lookup('ts') → 'video/mp2t' is in file-type's supportedMimeTypes,
    // so the check below would throw INVALID_EXTENSION on every TypeScript
    // source upload.
    const policyMime = TWENTY_MIME_POLICY[ext];

    if (isDefined(policyMime)) {
      return { mimeType: policyMime, ext };
    }

    const mimeTypeFromExtension = lookup(ext);

    if (
      mimeTypeFromExtension &&
      supportedMimeTypes.has(mimeTypeFromExtension)
    ) {
      throw new FileStorageException(
        `File content does not match its extension. The file has extension '${ext}' (expected mime type: ${mimeTypeFromExtension}), but the file content could not be detected as this type. The file may be corrupted, have the wrong extension, or be a security risk.`,
        FileStorageExceptionCode.INVALID_EXTENSION,
        {
          userFriendlyMessage: msg`The file extension doesn't match the file content. Please check that your file is not corrupted and has the correct extension.`,
        },
      );
    }

    mimeType = mimeTypeFromExtension ?? 'application/octet-stream';
  }

  return {
    mimeType,
    ext,
  };
};
