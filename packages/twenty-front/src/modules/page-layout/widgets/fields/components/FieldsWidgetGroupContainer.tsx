import { styled } from '@linaria/react';
import { useContext, useState } from 'react';
import { IconChevronDown } from 'twenty-ui/icon';
import { AnimatedExpandableContainer } from 'twenty-ui/layout';
import { ThemeContext, themeCssVariables } from 'twenty-ui/theme-constants';

// Seção como cartão: borda, título em destaque e contador "preenchidos/total".
const StyledCard = styled.section`
  background: ${themeCssVariables.background.primary};
  border: 1px solid ${themeCssVariables.border.color.medium};
  border-radius: ${themeCssVariables.border.radius.md};
  box-sizing: border-box;
  margin: 0 ${themeCssVariables.spacing[3]} ${themeCssVariables.spacing[2]};
  padding: ${themeCssVariables.spacing[2]} ${themeCssVariables.spacing[3]};
`;

const StyledHeader = styled.header`
  align-items: center;
  cursor: pointer;
  display: flex;
  gap: ${themeCssVariables.spacing[2]};
  min-height: 28px;
`;

const StyledTitleLabel = styled.div`
  color: ${themeCssVariables.font.color.primary};
  font-weight: ${themeCssVariables.font.weight.semiBold};
  min-width: 0;
  overflow-wrap: anywhere;
`;

// Seção com algum campo preenchido: contador em destaque (azul)
const StyledCounter = styled.span<{ hasFilledFields: boolean }>`
  background: ${({ hasFilledFields }) =>
    hasFilledFields
      ? themeCssVariables.color.blue3
      : themeCssVariables.background.transparent.light};
  border-radius: ${themeCssVariables.border.radius.pill};
  color: ${({ hasFilledFields }) =>
    hasFilledFields
      ? themeCssVariables.color.blue11
      : themeCssVariables.font.color.secondary};
  flex-shrink: 0;
  font-size: ${themeCssVariables.font.size.xs};
  font-weight: ${({ hasFilledFields }) =>
    hasFilledFields
      ? themeCssVariables.font.weight.semiBold
      : themeCssVariables.font.weight.regular};
  padding: 1px ${themeCssVariables.spacing[2]};
`;

// Ponto no título: vermelho = campo que trava a próxima etapa; âmbar = aviso
const StyledMarker = styled.span<{ marker: 'required' | 'advisory' }>`
  background: ${({ marker }) =>
    marker === 'required'
      ? themeCssVariables.color.red5
      : themeCssVariables.color.amber5};
  border-radius: 50%;
  flex-shrink: 0;
  height: 7px;
  width: 7px;
`;

const StyledChevronWrapper = styled.div<{ isExpanded: boolean }>`
  color: ${themeCssVariables.font.color.tertiary};
  display: flex;
  flex-shrink: 0;
  transform: ${({ isExpanded }) =>
    isExpanded ? 'rotate(0deg)' : 'rotate(-90deg)'};
  transition: transform
    calc(${themeCssVariables.animation.duration.normal} * 1s) ease;
`;

type FieldsWidgetGroupContainerProps = {
  children: React.ReactNode;
  title: string;
  defaultExpanded?: boolean;
  // Quando informados, aparece o contador "preenchidos/total" ao lado do título
  filledCount?: number;
  totalCount?: number;
  // Precatur: ponto no título quando há campo exigido ou aviso dentro
  marker?: 'required' | 'advisory';
};

export const FieldsWidgetGroupContainer = ({
  children,
  title,
  defaultExpanded = true,
  filledCount,
  totalCount,
  marker,
}: FieldsWidgetGroupContainerProps) => {
  const { theme } = useContext(ThemeContext);
  const [isExpanded, setIsExpanded] = useState(defaultExpanded);

  const handleToggleGroup = () =>
    setIsExpanded((previousIsExpanded) => !previousIsExpanded);

  const shouldShowCounter =
    filledCount !== undefined && totalCount !== undefined && totalCount > 0;

  return (
    <StyledCard>
      <StyledHeader onClick={handleToggleGroup}>
        <StyledChevronWrapper isExpanded={isExpanded}>
          <IconChevronDown
            size={theme.icon.size.md}
            stroke={theme.icon.stroke.sm}
          />
        </StyledChevronWrapper>
        <StyledTitleLabel>{title}</StyledTitleLabel>
        {shouldShowCounter && (
          <StyledCounter hasFilledFields={filledCount > 0}>
            {filledCount}/{totalCount}
          </StyledCounter>
        )}
        {marker !== undefined && (
          <StyledMarker
            marker={marker}
            title={
              marker === 'required'
                ? 'Tem campo obrigatório para a próxima etapa'
                : 'Tem campo recomendado (não trava a etapa)'
            }
          />
        )}
      </StyledHeader>
      <AnimatedExpandableContainer
        isExpanded={isExpanded}
        initial={false}
        mode="fit-content"
      >
        {children}
      </AnimatedExpandableContainer>
    </StyledCard>
  );
};
