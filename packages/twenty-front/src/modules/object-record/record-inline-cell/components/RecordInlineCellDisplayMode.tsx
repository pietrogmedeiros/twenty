import { styled } from '@linaria/react';

import { FieldContext } from '@/object-record/record-field/ui/contexts/FieldContext';
import { useIsFieldEmpty } from '@/object-record/record-field/ui/hooks/useIsFieldEmpty';
import { useIsFieldInputOnly } from '@/object-record/record-field/ui/hooks/useIsFieldInputOnly';
import {
  useRecordInlineCellContext,
  type RecordInlineCellContextProps,
} from '@/object-record/record-inline-cell/components/RecordInlineCellContext';
import { RecordInlineCellButton } from '@/object-record/record-inline-cell/components/RecordInlineCellEditButton';
import { usePrecaturFieldCopyText } from '@/precatur-fields/hooks/usePrecaturFieldCopyText';
import { useLingui } from '@lingui/react/macro';
import { useContext } from 'react';
import { isDefined } from 'twenty-shared/utils';
import { IconCopy } from 'twenty-ui/icon';
import { themeCssVariables } from 'twenty-ui/theme-constants';
import { useCopyToClipboard } from '~/hooks/useCopyToClipboard';

const StyledRecordInlineCellNormalModeOuterContainer = styled.div<
  Pick<
    RecordInlineCellContextProps,
    'isDisplayModeFixHeight' | 'disableHoverEffect' | 'readonly'
  > & { isHovered?: boolean }
>`
  align-items: center;
  background-color: ${({ isHovered, readonly, disableHoverEffect }) =>
    isHovered && !readonly && !disableHoverEffect
      ? themeCssVariables.background.transparent.light
      : 'transparent'};
  border-radius: ${themeCssVariables.border.radius.md};
  cursor: ${({ isHovered, readonly }) =>
    isHovered && !readonly ? 'pointer' : 'default'};
  display: flex;
  height: ${({ isDisplayModeFixHeight }) =>
    isDisplayModeFixHeight ? '16px' : 'auto'};
  min-height: 16px;
  outline: 1px solid
    ${({ isHovered, readonly }) =>
      isHovered && readonly
        ? themeCssVariables.border.color.medium
        : 'transparent'};
  overflow: hidden;
  padding-left: ${themeCssVariables.spacing[1]};
  padding-right: ${themeCssVariables.spacing[1]};
`;

const StyledRecordInlineCellNormalModeInnerContainer = styled.div<{
  isMultiline: boolean;
}>`
  align-content: center;
  align-items: center;
  color: ${themeCssVariables.font.color.primary};
  height: fit-content;
  min-width: 0;

  overflow: hidden;
  overflow-wrap: ${({ isMultiline }) => (isMultiline ? 'anywhere' : 'normal')};
  padding-bottom: 2px;
  padding-top: 2px;

  text-overflow: ellipsis;
  white-space: ${({ isMultiline }) => (isMultiline ? 'normal' : 'nowrap')};
`;

const StyledEmptyField = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.light};
  display: flex;
  height: 20px;
`;

const RecordInlineCellCopyButton = () => {
  const { t } = useLingui();
  const copyText = usePrecaturFieldCopyText();
  const { copyToClipboard } = useCopyToClipboard();

  if (!isDefined(copyText)) {
    return null;
  }

  return (
    // O clique copia e não chega ao card (não abre a edição nem o registro)
    <div onClick={(event) => event.stopPropagation()}>
      <RecordInlineCellButton
        Icon={IconCopy}
        onClick={() => copyToClipboard(copyText, t`Text copied to clipboard`)}
      />
    </div>
  );
};

export const RecordInlineCellDisplayMode = ({
  children,
  onClick,
  isHovered,
}: React.PropsWithChildren<{
  isHovered: boolean;
  onClick?: () => void;
}>) => {
  const { t } = useLingui();

  const {
    editModeContentOnly,
    label,
    buttonIcon,
    readonly,
    showLabel,
    isMultilineDisplay,
    isDisplayModeFixHeight,
  } = useRecordInlineCellContext();

  const { isForbidden, isDisplayModeFixHeight: isFieldDisplayModeFixHeight } =
    useContext(FieldContext);

  // Célula de altura fixa nunca quebra linha: o texto quebrado ficaria
  // escondido em vez de cortado com "..." (ex.: registro expandido de uma
  // relação). Quem não informa isMultilineDisplay (ex.: célula de relações de
  // nota/tarefa) segue o nome visível; os balões dos cards informam false
  const isFixHeight =
    (isDisplayModeFixHeight ?? isFieldDisplayModeFixHeight) === true;
  const isMultiline =
    !isFixHeight && (isMultilineDisplay ?? showLabel ?? false);

  const isFieldEmpty = useIsFieldEmpty();
  const showEditButton =
    buttonIcon &&
    isHovered &&
    !readonly &&
    !isFieldEmpty &&
    !editModeContentOnly;

  const isFieldInputOnly = useIsFieldInputOnly();

  // Precatur: copiar só passando o mouse, sem abrir a edição (vale também
  // para campo só de leitura, como os espelhados da análise). O texto só é
  // calculado com o mouse em cima (não pesa nos cards do kanban)
  const showCopyButton = isHovered && !editModeContentOnly && !isForbidden;

  // Com o nome do campo já visível ao lado (painel do card), o vazio é só "—";
  // sem o nome (kanban, calendário), o placeholder continua sendo o nome do campo.
  const emptyPlaceHolder = isMultiline ? '—' : (label ?? t`Empty`);

  const shouldShowValue = !isFieldEmpty || isFieldInputOnly || isForbidden;

  const shouldShowEmptyPlaceholder = isFieldEmpty && !isForbidden;

  return (
    <>
      <StyledRecordInlineCellNormalModeOuterContainer
        isHovered={isHovered}
        readonly={readonly}
        onClick={onClick}
      >
        <StyledRecordInlineCellNormalModeInnerContainer
          isMultiline={isMultiline}
        >
          {shouldShowValue ? (
            children
          ) : shouldShowEmptyPlaceholder ? (
            <StyledEmptyField>{emptyPlaceHolder}</StyledEmptyField>
          ) : null}
        </StyledRecordInlineCellNormalModeInnerContainer>
      </StyledRecordInlineCellNormalModeOuterContainer>
      {showCopyButton && <RecordInlineCellCopyButton />}
      {showEditButton && (
        <RecordInlineCellButton Icon={buttonIcon} onClick={onClick} />
      )}
    </>
  );
};
