import { useUploadAttachmentFile } from '@/activities/files/hooks/useUploadAttachmentFile';
import { useObjectMetadataItem } from '@/object-metadata/hooks/useObjectMetadataItem';
import { useObjectPermissionsForObject } from '@/object-record/hooks/useObjectPermissionsForObject';
import { PRECATUR_DOCUMENT_FOLDER } from '@/precatur-documents/constants/PrecaturDocumentFolder';
import { usePrecaturDocumentFolder } from '@/precatur-documents/hooks/usePrecaturDocumentFolder';
import { usePrecaturDocumentRequirementContext } from '@/precatur-documents/hooks/usePrecaturDocumentRequirementContext';
import { precaturStageMoveAttachmentsState } from '@/precatur-stage-move/states/precaturStageMoveAttachmentsState';
import { type PrecaturStageMoveItemState } from '@/precatur-stage-move/utils/getPrecaturStageMoveItemStates';
import { useHasPermissionFlag } from '@/settings/roles/hooks/useHasPermissionFlag';
import { useSnackBar } from '@/ui/feedback/snack-bar-manager/hooks/useSnackBar';
import { useSetAtomState } from '@/ui/utilities/state/jotai/hooks/useSetAtomState';
import { styled } from '@linaria/react';
import { type ChangeEvent, useRef, useState } from 'react';
import { isDefined } from 'twenty-shared/utils';
import { IconCheck } from 'twenty-ui/icon';
import { v4 } from 'uuid';
import { Button } from 'twenty-ui/input';
import { themeCssVariables } from 'twenty-ui/theme-constants';
import { PermissionFlagType } from '~/generated-metadata/graphql';

const StyledRow = styled.div`
  align-items: center;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  justify-content: space-between;
  min-height: 32px;
  padding: 0 ${themeCssVariables.spacing[1]};
`;

const StyledLabel = styled.span<{ isDone: boolean }>`
  align-items: center;
  color: ${({ isDone }) =>
    isDone
      ? themeCssVariables.font.color.tertiary
      : themeCssVariables.font.color.primary};
  display: flex;
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledPendingDot = styled.span`
  background: ${themeCssVariables.color.red5};
  border-radius: 50%;
  display: inline-block;
  flex-shrink: 0;
  height: 7px;
  width: 7px;
`;

const StyledDone = styled.span`
  align-items: center;
  color: ${themeCssVariables.color.green};
  display: flex;
  font-size: ${themeCssVariables.font.size.sm};
  gap: ${themeCssVariables.spacing[1]};
`;

const StyledHint = styled.span`
  color: ${themeCssVariables.font.color.tertiary};
  font-size: ${themeCssVariables.font.size.sm};
`;

const StyledFileInput = styled.input`
  display: none;
`;

type PrecaturStageMoveDocumentListProps = {
  objectNameSingular: string;
  recordId: string;
  documentStates: PrecaturStageMoveItemState[];
  onUploaded: () => Promise<void>;
};

// Documentos que faltam para a etapa. "Anexar" já leva o tipo e grava onde a
// aba Arquivos gravaria (a pasta do caso). O id do anexo nasce aqui e fica
// registrado: se o pop-up for cancelado, o anexo vai para a lixeira.
export const PrecaturStageMoveDocumentList = ({
  objectNameSingular,
  recordId,
  documentStates,
  onUploaded,
}: PrecaturStageMoveDocumentListProps) => {
  const targetRecord = {
    id: recordId,
    targetObjectNameSingular: objectNameSingular,
  };
  const requirementContext =
    usePrecaturDocumentRequirementContext(targetRecord);
  const documentFolder = usePrecaturDocumentFolder(
    targetRecord,
    requirementContext.linkedTargets,
  );
  const { uploadAttachmentFile } = useUploadAttachmentFile();
  const { enqueueErrorSnackBar } = useSnackBar();
  const setPrecaturStageMoveAttachments = useSetAtomState(
    precaturStageMoveAttachmentsState,
  );

  const { objectMetadataItem } = useObjectMetadataItem({ objectNameSingular });
  const canUpdate = useObjectPermissionsForObject(
    objectMetadataItem.id,
  ).canUpdateObjectRecords;
  const hasUploadPermission = useHasPermissionFlag(
    PermissionFlagType.UPLOAD_FILE,
  );
  const canUpload = canUpdate && hasUploadPermission;

  const inputRef = useRef<HTMLInputElement>(null);
  // Tipo do documento do botão clicado, até o arquivo ser escolhido
  const [pendingDocumentType, setPendingDocumentType] = useState<string | null>(
    null,
  );
  const [uploadingDocumentType, setUploadingDocumentType] = useState<
    string | null
  >(null);

  const openFilePicker = (documentType: string) => {
    setPendingDocumentType(documentType);
    inputRef.current?.click();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const documentType = pendingDocumentType;
    const files = isDefined(event.target.files)
      ? Array.from(event.target.files)
      : [];

    // Permite escolher o mesmo arquivo de novo
    event.target.value = '';

    if (!isDefined(documentType) || files.length === 0) {
      return;
    }

    setUploadingDocumentType(documentType);
    setPrecaturStageMoveAttachments((previous) => ({
      ...previous,
      uploadingCount: previous.uploadingCount + 1,
    }));

    try {
      for (const file of files) {
        const attachmentId = v4();

        await uploadAttachmentFile(file, documentFolder.uploadTarget, {
          id: attachmentId,
          [PRECATUR_DOCUMENT_FOLDER.documentTypeFieldName]: documentType,
        });
        setPrecaturStageMoveAttachments((previous) => ({
          ...previous,
          createdAttachmentIds: [
            ...previous.createdAttachmentIds,
            attachmentId,
          ],
        }));
      }
      await onUploaded();
    } catch (error) {
      enqueueErrorSnackBar({
        message:
          error instanceof Error
            ? `Não foi possível anexar: ${error.message}`
            : 'Não foi possível anexar o documento.',
      });
    } finally {
      setUploadingDocumentType(null);
      setPrecaturStageMoveAttachments((previous) => ({
        ...previous,
        uploadingCount: Math.max(0, previous.uploadingCount - 1),
      }));
    }
  };

  return (
    <>
      <StyledFileInput
        ref={inputRef}
        type="file"
        multiple
        onChange={handleFileChange}
      />
      {documentStates.map(({ item, isDone }) => (
        <StyledRow key={item.name}>
          <StyledLabel isDone={isDone}>
            {!isDone && <StyledPendingDot />}
            {item.label}
          </StyledLabel>
          {isDone ? (
            <StyledDone>
              <IconCheck size={14} />
              Anexado
            </StyledDone>
          ) : canUpload ? (
            <Button
              title={
                uploadingDocumentType === item.name ? 'Enviando…' : 'Anexar'
              }
              size="small"
              variant="secondary"
              isLoading={uploadingDocumentType === item.name}
              disabled={isDefined(uploadingDocumentType)}
              onClick={() => openFilePicker(item.name)}
            />
          ) : (
            <StyledHint>Sem permissão para anexar</StyledHint>
          )}
        </StyledRow>
      ))}
    </>
  );
};
