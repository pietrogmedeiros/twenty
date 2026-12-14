import {
  PermissionsException,
  PermissionsExceptionCode,
} from 'src/engine/metadata-modules/permissions/permissions.exception';

// Precatur: só a recusa de leitura (objeto ou campo) deixa a busca pular o
// objeto. Outros erros de permissão (ex.: perfil sem permissões carregadas)
// e erros comuns continuam derrubando a busca, para não esconder problema.
export const isPermissionDeniedError = (
  error: unknown,
): error is PermissionsException =>
  error instanceof PermissionsException &&
  error.code === PermissionsExceptionCode.PERMISSION_DENIED;
