import { styled } from '@linaria/react';
import { useState } from 'react';

import { AttachmentDropdown } from '@/activities/files/components/AttachmentDropdown';
import { downloadFile } from '@/activities/files/utils/downloadFile';
import { type AttachmentWithFile } from '@/activities/files/utils/filterAttachmentsWithFile';
import { useDestroyOneRecord } from '@/object-record/hooks/useDestroyOneRecord';
import { useUpdateOneRecord } from '@/object-record/hooks/useUpdateOneRecord';
import { useHasPermissionFlag } from '@/settings/roles/hooks/useHasPermissionFlag';
import { SettingsTextInput } from '@/ui/input/components/SettingsTextInput';
import { CoreObjectNameSingular } from 'twenty-shared/types';
import { getSafeUrl } from 'twenty-shared/utils';
import { themeCssVariables } from 'twenty-ui/theme-constants';
import { PermissionFlagType } from '~/generated-metadata/graphql';
import { getFileNameAndExtension } from '~/utils/file/getFileNameAndExtension';

const StyledFile = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[1]};
  justify-content: flex-end;
  min-width: 0;
`;

const StyledLink = styled.a`
  color: ${themeCssVariables.font.color.secondary};
  max-width: 260px;
  overflow: hidden;
  text-decoration: none;
  text-overflow: ellipsis;
  white-space: nowrap;

  &:hover {
    color: ${themeCssVariables.font.color.primary};
    text-decoration: underline;
  }
`;

type PrecaturDocumentFileLinkProps = {
  attachment: AttachmentWithFile;
};

// Arquivo na mesma linha do documento: nome (abre em outra aba) e o menu de
// baixar, renomear e excluir.
export const PrecaturDocumentFileLink = ({
  attachment,
}: PrecaturDocumentFileLinkProps) => {
  const { name: originalName, extension } = getFileNameAndExtension(
    attachment.file.label,
  );
  const [isEditing, setIsEditing] = useState(false);
  const [fileName, setFileName] = useState(originalName);

  const hasDownloadPermission = useHasPermissionFlag(
    PermissionFlagType.DOWNLOAD_FILE,
  );
  const { destroyOneRecord } = useDestroyOneRecord({
    objectNameSingular: CoreObjectNameSingular.Attachment,
  });
  const { updateOneRecord } = useUpdateOneRecord();

  const saveName = () => {
    setIsEditing(false);

    const newName = `${fileName}${extension}`;

    updateOneRecord({
      objectNameSingular: CoreObjectNameSingular.Attachment,
      idToUpdate: attachment.id,
      updateOneRecordInput: {
        name: newName,
        file: [{ fileId: attachment.file.fileId, label: newName }],
      },
    });
  };

  return (
    <StyledFile>
      {isEditing ? (
        <SettingsTextInput
          instanceId={`precatur-document-${attachment.id}-name`}
          value={fileName}
          onChange={setFileName}
          onBlur={saveName}
          onKeyDown={(event) => {
            if (event.key === 'Enter') {
              saveName();
            }
          }}
          autoFocusOnMount
        />
      ) : (
        <StyledLink
          href={getSafeUrl(attachment.file.url)}
          target="_blank"
          rel="noopener noreferrer"
          title={`${fileName}${extension}`}
        >
          {fileName}
          {extension}
        </StyledLink>
      )}
      <AttachmentDropdown
        attachmentId={attachment.id}
        hasDownloadPermission={hasDownloadPermission}
        onDownload={() =>
          downloadFile(attachment.file.url, `${fileName}${extension}`)
        }
        onDelete={() => destroyOneRecord(attachment.id)}
        onRename={() => setIsEditing(true)}
      />
    </StyledFile>
  );
};
