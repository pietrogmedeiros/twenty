import { styled } from '@linaria/react';

import { type FieldMetadataItem } from '@/object-metadata/types/FieldMetadataItem';
import { themeCssVariables } from 'twenty-ui/theme-constants';

type EventFieldDiffLabelProps = {
  fieldMetadataItem: FieldMetadataItem;
};

const StyledUpdatedFieldContainer = styled.div`
  color: ${themeCssVariables.font.color.secondary};
  font-weight: ${themeCssVariables.font.weight.medium};
  overflow-wrap: anywhere;
  white-space: normal;
`;

// "Etapa:" — sem ícone, no formato "Campo: antes → depois".
export const EventFieldDiffLabel = ({
  fieldMetadataItem,
}: EventFieldDiffLabelProps) => {
  return (
    <StyledUpdatedFieldContainer>
      {fieldMetadataItem.label}:
    </StyledUpdatedFieldContainer>
  );
};
