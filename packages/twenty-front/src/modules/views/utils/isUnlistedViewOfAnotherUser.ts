import { isDefined } from 'twenty-shared/utils';

import { type FlatView } from '@/metadata-store/types/FlatView';
import { ViewVisibility } from '~/generated-metadata/graphql';

// A visualização pessoal (UNLISTED) só é devolvida ao dono quando a tela
// carrega, mas o aviso ao vivo de metadados vai para todo o workspace e fica
// guardado no navegador. Sem este filtro, a visualização pessoal de um colega
// aparecia em "Minhas visualizações não listadas" de quem estava com o CRM
// aberto. Visualização pessoal sem dono (usuário removido) também fica oculta,
// como no servidor.
export const isUnlistedViewOfAnotherUser = ({
  view,
  currentUserWorkspaceId,
}: {
  view: Pick<FlatView, 'visibility' | 'createdByUserWorkspaceId'>;
  currentUserWorkspaceId: string | null | undefined;
}): boolean => {
  if (view.visibility !== ViewVisibility.UNLISTED) {
    return false;
  }

  if (!isDefined(currentUserWorkspaceId)) {
    return false;
  }

  return view.createdByUserWorkspaceId !== currentUserWorkspaceId;
};
