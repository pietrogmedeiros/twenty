import { msg } from '@lingui/core/macro';
import { isDefined } from 'twenty-shared/utils';

import {
  CommonQueryRunnerException,
  CommonQueryRunnerExceptionCode,
} from 'src/engine/api/common/common-query-runners/errors/common-query-runner.exception';
import { type GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import {
  PRECATUR_CHAT_REACTIONS_FIELD_NAME,
  type PrecaturChatReactions,
} from 'src/modules/precatur-chat/constants/precatur-chat-reactions.constant';
import { togglePrecaturChatReaction } from 'src/modules/precatur-chat/utils/toggle-precatur-chat-reaction.util';

type ReactionRecord = { id: string } & Record<string, unknown>;

// Espera pela vez de gravar: até ~5 s (cada reação leva milissegundos)
const LOCK_ATTEMPTS = 50;
const LOCK_RETRY_DELAY_IN_MS = 100;
const LOCK_NAMESPACE = 'precatur-chat-reaction';

const wait = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));

// Grava a reação com uma trava por mensagem (advisory lock do Postgres, numa
// conexão separada): duas pessoas reagindo ao mesmo tempo gravam uma depois
// da outra, e a segunda lê o JSON já com a reação da primeira. Sem a trava,
// o "ler, alterar, gravar" de uma apagaria a reação da outra.
// Por que não "SELECT ... FOR UPDATE" numa transação: a gravação do ORM do
// Twenty faz consultas internas (antes/depois, para os eventos) fora da
// transação, que esperariam pela própria trava até estourar o tempo. Assim, a
// leitura e a gravação seguem o caminho normal, a gravação é confirmada na
// hora e o evento de tempo real sai com o valor já gravado.
// Grava só o campo de reações, pelo repositório de sistema: não passa pelas
// travas de edição (não marca "editada" nem guarda versão) e não dispara
// menção, sino nem e-mail (esses só olham mensagem criada).
// Chame dentro de executeInWorkspaceContext. Sem a mensagem: null.
export const writePrecaturChatReactionToggle = async ({
  globalWorkspaceOrmManager,
  workspaceId,
  objectNameSingular,
  messageId,
  emoji,
  workspaceMemberId,
  extraWhere = {},
}: {
  globalWorkspaceOrmManager: GlobalWorkspaceOrmManager;
  workspaceId: string;
  objectNameSingular: string;
  messageId: string;
  emoji: string;
  workspaceMemberId: string;
  // Condição a mais para achar a mensagem (ex.: a conversa direta do par)
  extraWhere?: Record<string, unknown>;
}): Promise<PrecaturChatReactions | null> => {
  const repository =
    await globalWorkspaceOrmManager.getRepository<ReactionRecord>(
      workspaceId,
      objectNameSingular,
      { shouldBypassPermissionChecks: true },
    );
  const dataSource =
    await globalWorkspaceOrmManager.getGlobalWorkspaceDataSource();
  const lockQueryRunner = dataSource.createQueryRunner();
  const lockParameters = [LOCK_NAMESPACE, messageId];

  await lockQueryRunner.connect();

  try {
    let hasLock = false;

    for (let attempt = 0; attempt < LOCK_ATTEMPTS && !hasLock; attempt++) {
      if (attempt > 0) {
        await wait(LOCK_RETRY_DELAY_IN_MS);
      }

      const [row] = (await lockQueryRunner.query(
        'SELECT pg_try_advisory_lock(hashtext($1), hashtext($2)) AS "locked"',
        lockParameters,
      )) as { locked: boolean }[];

      hasLock = row?.locked === true;
    }

    if (!hasLock) {
      throw new CommonQueryRunnerException(
        `Chat reaction lock not acquired for message ${messageId}`,
        CommonQueryRunnerExceptionCode.INVALID_QUERY_INPUT,
        {
          userFriendlyMessage: msg`Muitas reações ao mesmo tempo. Tente de novo.`,
        },
      );
    }

    try {
      const message = await repository.findOne({
        where: { id: messageId, ...extraWhere },
      });

      if (!isDefined(message)) {
        return null;
      }

      const reactions = togglePrecaturChatReaction(
        message[PRECATUR_CHAT_REACTIONS_FIELD_NAME],
        emoji,
        workspaceMemberId,
      );

      await repository.update(
        { id: messageId },
        { [PRECATUR_CHAT_REACTIONS_FIELD_NAME]: reactions },
      );

      return reactions;
    } finally {
      await lockQueryRunner.query(
        'SELECT pg_advisory_unlock(hashtext($1), hashtext($2))',
        lockParameters,
      );
    }
  } finally {
    await lockQueryRunner.release();
  }
};
