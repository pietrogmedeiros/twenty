import { type WorkspacePreQueryHookInstance } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/interfaces/workspace-query-hook.interface';

import { msg } from '@lingui/core/macro';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import {
  WorkspaceQueryHook,
  type WorkspaceQueryHookKey,
} from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/decorators/workspace-query-hook.decorator';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PRECATUR_DIRECT_CHAT_OBJECT_NAMES } from 'src/modules/precatur-private-objects/precatur-private-objects.constant';

const OPERATIONS = [
  'findMany',
  'findOne',
  'groupBy',
  'createOne',
  'createMany',
  'updateOne',
  'updateMany',
  'deleteOne',
  'deleteMany',
  'destroyOne',
  'destroyMany',
  'restoreOne',
  'restoreMany',
  'findDuplicates',
  'mergeMany',
] as const;

// Segunda barreira (a primeira é não dar acesso a nenhum perfil): pela API
// genérica do Twenty, só o servidor (sistema) e as integrações (chave de API)
// chegam na conversa direta. Pessoas logadas, inclusive administradores, usam
// só as consultas próprias da conversa direta.
export const refusePrecaturDirectChatGenericAccess = (
  authContext: WorkspaceAuthContext,
): void => {
  if (authContext.type === 'system' || authContext.type === 'apiKey') {
    return;
  }

  throw new CommonQueryRunnerException(
    'Direct conversations are only available through their own queries',
    CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
    {
      userFriendlyMessage: msg`A conversa direta só abre pela caixa Bate-papos.`,
    },
  );
};

const buildDenyHook = (key: WorkspaceQueryHookKey) => {
  @WorkspaceQueryHook(key)
  class PrecaturDirectChatDenyPreQueryHook implements WorkspacePreQueryHookInstance {
    async execute<T>(
      authContext: WorkspaceAuthContext,
      _objectName: string,
      payload: T,
    ): Promise<T> {
      refusePrecaturDirectChatGenericAccess(authContext);

      return payload;
    }
  }

  // Nome único por gancho (o Nest identifica provedores pela classe)
  Object.defineProperty(PrecaturDirectChatDenyPreQueryHook, 'name', {
    value: `PrecaturDirectChatDenyPreQueryHook_${key.replace('.', '_')}`,
  });

  return PrecaturDirectChatDenyPreQueryHook;
};

export const PRECATUR_DIRECT_CHAT_PRE_QUERY_HOOKS =
  PRECATUR_DIRECT_CHAT_OBJECT_NAMES.flatMap((objectName) =>
    OPERATIONS.map((operation) =>
      buildDenyHook(`${objectName}.${operation}` as WorkspaceQueryHookKey),
    ),
  );
