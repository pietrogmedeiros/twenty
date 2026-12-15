import { styled } from '@linaria/react';
import { useEffect, useState } from 'react';
import { isDefined } from 'twenty-shared/utils';
import { IconX } from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';

const StyledPendingFile = styled.span`
  align-items: center;
  background: ${themeCssVariables.background.transparent.light};
  border-radius: ${themeCssVariables.border.radius.sm};
  color: ${themeCssVariables.font.color.secondary};
  display: inline-flex;
  font-size: ${themeCssVariables.font.size.sm};
  gap: ${themeCssVariables.spacing[1]};
  max-width: 100%;
  padding: 2px ${themeCssVariables.spacing[2]};
`;

const StyledThumbnail = styled.img`
  border-radius: ${themeCssVariables.border.radius.xs};
  height: 32px;
  object-fit: cover;
  width: 32px;
`;

const StyledName = styled.span`
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
`;

type PrecaturChatPendingFileChipProps = {
  file: File;
  onRemove: () => void;
};

// Arquivo esperando o envio. Imagem (print colado) mostra a miniatura, para a
// pessoa conferir o que vai mandar antes de apertar Enter.
export const PrecaturChatPendingFileChip = ({
  file,
  onRemove,
}: PrecaturChatPendingFileChipProps) => {
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!file.type.startsWith('image/')) {
      return;
    }

    const url = URL.createObjectURL(file);

    setPreviewUrl(url);

    return () => {
      URL.revokeObjectURL(url);
      setPreviewUrl(null);
    };
  }, [file]);

  return (
    <StyledPendingFile title={file.name}>
      {isDefined(previewUrl) && (
        // Não arrastável: soltar a miniatura na conversa não deve anexar de novo
        <StyledThumbnail src={previewUrl} alt="" draggable={false} />
      )}
      <StyledName>{file.name}</StyledName>
      <IconX
        size={12}
        cursor="pointer"
        aria-label={`Remover ${file.name}`}
        onClick={onRemove}
      />
    </StyledPendingFile>
  );
};
