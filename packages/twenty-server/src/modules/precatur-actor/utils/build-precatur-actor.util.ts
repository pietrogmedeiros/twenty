import { FieldActorSource } from 'twenty-shared/types';
import { isDefined } from 'twenty-shared/utils';

import { type SystemWorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';

// Precatur (09/12/2026): as automações que reagem a uma mudança feita por
// alguém (ex.: a advogada reprova a análise → o negócio vai para Perdido)
// gravam EM NOME DE QUEM DISPAROU. Antes o histórico do negócio mostrava
// "Sistema" e escondia quem decidiu.
//
// O contexto continua de sistema (sem checagem de permissão: a automação
// precisa gravar campos que a pessoa talvez não possa editar), só carrega o
// membro que o ORM copia para o evento — e a timeline usa como autor.
export type PrecaturActorAuthContext = SystemWorkspaceAuthContext & {
  workspaceMemberId?: string;
};

export const buildPrecaturActorAuthContext = (
  workspaceId: string,
  actorMemberId?: string | null,
): PrecaturActorAuthContext =>
  isDefined(actorMemberId)
    ? {
        ...buildSystemAuthContext(workspaceId),
        workspaceMemberId: actorMemberId,
      }
    : buildSystemAuthContext(workspaceId);

export type PrecaturActorMember = {
  id: string;
  name?: { firstName?: string | null; lastName?: string | null } | null;
};

export type PrecaturActor = {
  source: FieldActorSource;
  workspaceMemberId: string | null;
  name: string;
  context: Record<string, never>;
};

export const getPrecaturMemberFullName = (
  member: PrecaturActorMember | null | undefined,
): string | undefined => {
  const fullName = [member?.name?.firstName, member?.name?.lastName]
    .map((part) => part?.trim())
    .filter((part) => isDefined(part) && part.length > 0)
    .join(' ');

  return fullName.length > 0 ? fullName : undefined;
};

// "Criado por" / "Atualizado por" do registro gravado pela automação: a pessoa
// que disparou (como se ela tivesse feito) ou, sem ninguém por trás (API,
// rotina agendada), o próprio Sistema — nunca o autor anterior do registro.
export const buildPrecaturActor = (
  member?: PrecaturActorMember | null,
): PrecaturActor =>
  isDefined(member)
    ? {
        source: FieldActorSource.MANUAL,
        workspaceMemberId: member.id,
        name: getPrecaturMemberFullName(member) ?? '',
        context: {},
      }
    : {
        source: FieldActorSource.SYSTEM,
        workspaceMemberId: null,
        name: 'Sistema',
        context: {},
      };
