import { styled } from '@linaria/react';
import { useContext } from 'react';
import { ThemeContext, themeCssVariables } from 'twenty-ui/theme-constants';

import { FieldContext } from '@/object-record/record-field/ui/contexts/FieldContext';
import { useFieldFocus } from '@/object-record/record-field/ui/hooks/useFieldFocus';
import { RecordInlineCellValue } from '@/object-record/record-inline-cell/components/RecordInlineCellValue';
import { getRecordFieldInputInstanceId } from '@/object-record/utils/getRecordFieldInputId';

import { assertFieldMetadata } from '@/object-record/record-field/ui/types/guards/assertFieldMetadata';
import { isFieldText } from '@/object-record/record-field/ui/types/guards/isFieldText';
import { AppTooltip, TooltipDelay } from 'twenty-ui/surfaces';
import { FieldMetadataType } from '~/generated-metadata/graphql';
import { useRecordInlineCellContext } from './RecordInlineCellContext';

const StyledIconContainer = styled.div`
  align-items: center;
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  flex-shrink: 0;
  height: 24px;
  width: 16px;

  svg {
    align-items: center;
    display: flex;
    height: 16px;
    justify-content: center;
    width: 16px;
  }
`;

// Com o nome visível (painel do card), a linha cresce para o nome quebrar em mais
// de uma linha em vez de ser cortado com "...". Sem nome (cards do kanban): igual ao original.
const StyledLabelAndIconContainer = styled.div<{ isLabelShown: boolean }>`
  align-items: ${({ isLabelShown }) =>
    isLabelShown ? 'flex-start' : 'center'};
  align-self: flex-start;
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  gap: ${themeCssVariables.spacing[1]};
  height: ${({ isLabelShown }) => (isLabelShown ? 'auto' : '24px')};
  min-height: 24px;
`;

const StyledValueContainer = styled.div<{
  readonly: boolean;
  isLabelShown: boolean;
}>`
  align-items: ${({ isLabelShown }) => (isLabelShown ? 'center' : 'normal')};
  display: flex;
  min-height: ${({ isLabelShown }) => (isLabelShown ? '24px' : 'auto')};
  min-width: 0;
  position: relative;
  user-select: text;
  width: 100%;
`;

const StyledLabelContainer = styled.div<{ width?: number }>`
  align-items: center;
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  font-size: ${themeCssVariables.font.size.sm};
  line-height: 1.3;
  min-height: 24px;
  overflow-wrap: anywhere;
  white-space: normal;
  width: ${({ width }) => (width !== undefined ? `${width}px` : 'auto')};
`;

const StyledInlineCellBaseContainer = styled.div<{
  readonly: boolean;
  isLabelShown: boolean;
}>`
  align-items: ${({ isLabelShown }) =>
    isLabelShown ? 'flex-start' : 'center'};
  box-sizing: border-box;
  cursor: ${({ readonly }) => (readonly ? 'default' : 'pointer')};
  display: flex;
  gap: ${themeCssVariables.spacing[1]};
  height: fit-content;
  user-select: none;
  width: 100%;
`;

export const StyledSkeletonDiv = styled.div`
  height: 24px;
`;

export const RecordInlineCellContainer = () => {
  const { readonly, IconLabel, label, labelWidth, showLabel } =
    useRecordInlineCellContext();
  const { theme } = useContext(ThemeContext);

  const { recordId, fieldDefinition, onMouseEnter, onMouseLeave, anchorId } =
    useContext(FieldContext);

  if (isFieldText(fieldDefinition)) {
    assertFieldMetadata(FieldMetadataType.TEXT, isFieldText, fieldDefinition);
  }

  const { setIsFocused } = useFieldFocus();

  // Precatur: campo só de leitura também registra o mouse (o botão de copiar
  // aparece; a edição continua bloqueada pelo readonly)
  const handleContainerMouseEnter = () => {
    setIsFocused(true);
    onMouseEnter?.();
  };

  const handleContainerMouseLeave = () => {
    setIsFocused(false);
    onMouseLeave?.();
  };

  const labelId = `label-${getRecordFieldInputInstanceId({
    recordId,
    fieldName: fieldDefinition?.metadata?.fieldName,
  })}`;

  return (
    <StyledInlineCellBaseContainer
      readonly={readonly ?? false}
      isLabelShown={showLabel ?? false}
      onMouseEnter={handleContainerMouseEnter}
      onMouseLeave={handleContainerMouseLeave}
    >
      {(IconLabel || label) && (
        <StyledLabelAndIconContainer
          id={labelId}
          isLabelShown={showLabel ?? false}
        >
          {IconLabel ? (
            <StyledIconContainer>
              <IconLabel stroke={theme.icon.stroke.sm} />
            </StyledIconContainer>
          ) : (
            // Campo sem ícone: reserva o espaço dele, para o nome e o valor
            // ficarem alinhados com os demais campos do painel
            showLabel && <StyledIconContainer />
          )}
          {showLabel && (
            <StyledLabelContainer width={labelWidth}>
              {label}
            </StyledLabelContainer>
          )}
          {/* TODO: Displaying Tooltips on the board is causing performance issues https://react-tooltip.com/docs/examples/render */}
          {!showLabel && (
            <AppTooltip
              anchorSelect={`#${labelId}`}
              content={label}
              clickable
              noArrow
              place="bottom"
              positionStrategy="fixed"
              delay={TooltipDelay.shortDelay}
            />
          )}
        </StyledLabelAndIconContainer>
      )}
      <StyledValueContainer
        readonly={readonly ?? false}
        isLabelShown={showLabel ?? false}
        id={anchorId}
      >
        <RecordInlineCellValue />
      </StyledValueContainer>
    </StyledInlineCellBaseContainer>
  );
};
