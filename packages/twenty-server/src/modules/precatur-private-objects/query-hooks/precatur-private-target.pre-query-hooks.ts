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

// Todo objeto custom ganha ligações "target" em nota, tarefa, anexo e
// histórico. Apontar uma dessas para a conversa direta (ou o sino) e ler a
// ligação traria o registro pessoal junto. Pessoas logadas não criam nem
// mudam ligações para objetos pessoais; só o servidor e as integrações.
const OBJECTS_WITH_TARGETS = [
  'noteTarget',
  'taskTarget',
  'attachment',
  'timelineActivity',
];

const OPERATIONS = ['createOne', 'createMany', 'updateOne', 'updateMany'];

const PRIVATE_TARGET_FIELD_PATTERN =
  /^target(ConversaDireta|MensagemDireta|Notificacao)/;

export const refusePrecaturPrivateTargets = (
  authContext: WorkspaceAuthContext,
  data: unknown,
): void => {
  if (authContext.type === 'system' || authContext.type === 'apiKey') {
    return;
  }

  const records = Array.isArray(data) ? data : [data];
  const pointsToPrivateObject = records.some(
    (record) =>
      typeof record === 'object' &&
      record !== null &&
      Object.keys(record).some((fieldName) =>
        PRIVATE_TARGET_FIELD_PATTERN.test(fieldName),
      ),
  );

  if (pointsToPrivateObject) {
    throw new CommonQueryRunnerException(
      'Records cannot be linked to private Precatur objects',
      CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
      {
        userFriendlyMessage: msg`Não é possível ligar registros à conversa direta ou ao sino.`,
      },
    );
  }
};

const buildTargetHook = (key: WorkspaceQueryHookKey) => {
  @WorkspaceQueryHook(key)
  class PrecaturPrivateTargetPreQueryHook implements WorkspacePreQueryHookInstance {
    async execute<T>(
      authContext: WorkspaceAuthContext,
      _objectName: string,
      payload: T,
    ): Promise<T> {
      refusePrecaturPrivateTargets(
        authContext,
        (payload as { data?: unknown }).data,
      );

      return payload;
    }
  }

  // Nome único por gancho (o Nest identifica provedores pela classe)
  Object.defineProperty(PrecaturPrivateTargetPreQueryHook, 'name', {
    value: `PrecaturPrivateTargetPreQueryHook_${key.replace('.', '_')}`,
  });

  return PrecaturPrivateTargetPreQueryHook;
};

export const PRECATUR_PRIVATE_TARGET_PRE_QUERY_HOOKS =
  OBJECTS_WITH_TARGETS.flatMap((objectName) =>
    OPERATIONS.map((operation) =>
      buildTargetHook(`${objectName}.${operation}` as WorkspaceQueryHookKey),
    ),
  );
