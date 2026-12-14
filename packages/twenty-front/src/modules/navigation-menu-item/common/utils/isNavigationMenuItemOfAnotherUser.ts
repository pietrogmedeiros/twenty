import { isDefined } from 'twenty-shared/utils';

import { type NavigationMenuItem } from '~/generated-metadata/graphql';

// Favorito pessoal tem userWorkspaceId. O servidor só devolve os do próprio
// usuário quando a tela carrega, mas o aviso ao vivo de metadados vai para todo
// o workspace: sem este filtro, os favoritos de um colega apareciam nos
// favoritos de quem estava com o CRM aberto.
export const isNavigationMenuItemOfAnotherUser = ({
  item,
  currentUserWorkspaceId,
}: {
  item: Pick<NavigationMenuItem, 'userWorkspaceId'>;
  currentUserWorkspaceId: string | null | undefined;
}): boolean =>
  isDefined(item.userWorkspaceId) &&
  isDefined(currentUserWorkspaceId) &&
  item.userWorkspaceId !== currentUserWorkspaceId;
