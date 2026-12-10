import { type View } from '@/views/types/View';
import { isDefined } from 'twenty-shared/utils';
import { ViewType } from '~/generated-metadata/graphql';

// Precatur: campos que a seta do cartão de relação mostra, na ordem da visão.
// Só vale uma visão do tipo FIELDS_WIDGET do objeto relacionado: a visão da
// Tabela/Kanban/Calendário (que o Twenty também guarda em configuration.viewId
// quando o bloco troca de modo) nunca vira seleção. Sem visão válida ou sem
// campo visível: undefined = todos os campos (comportamento original).
export const getRelationCardFieldSelection = ({
  view,
  relationObjectMetadataId,
}: {
  view: View | undefined;
  relationObjectMetadataId: string;
}): string[] | undefined => {
  if (
    !isDefined(view) ||
    view.type !== ViewType.FIELDS_WIDGET ||
    view.objectMetadataId !== relationObjectMetadataId
  ) {
    return undefined;
  }

  const groupPositionById = new Map(
    (view.viewFieldGroups ?? []).map((group) => [
      group.id,
      group.isVisible && group.isActive ? group.position : null,
    ]),
  );

  const groupPosition = (groupId?: string | null) =>
    isDefined(groupId) ? groupPositionById.get(groupId) : -1;

  const selection = view.viewFields
    .filter(
      (viewField) =>
        viewField.isVisible &&
        isDefined(groupPosition(viewField.viewFieldGroupId)),
    )
    .sort(
      (a, b) =>
        (groupPosition(a.viewFieldGroupId) ?? 0) -
          (groupPosition(b.viewFieldGroupId) ?? 0) || a.position - b.position,
    )
    .map((viewField) => viewField.fieldMetadataId);

  return selection.length > 0 ? selection : undefined;
};
