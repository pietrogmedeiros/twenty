import { STANDARD_OBJECTS } from 'twenty-shared/metadata';
import { type ObjectsPermissions } from 'twenty-shared/types';

import { type FlatObjectMetadata } from 'src/engine/metadata-modules/flat-object-metadata/types/flat-object-metadata.type';
import { type RolePermissionConfig } from 'src/engine/twenty-orm/types/role-permission-config';

const WORKSPACE_MEMBER_OBJECT_UNIVERSAL_IDENTIFIER =
  STANDARD_OBJECTS.workspaceMember.universalIdentifier;

// Precatur: a busca procura em todos os objetos de uma vez. Um único objeto
// sem leitura para o perfil fazia a consulta dele falhar com PERMISSION_DENIED
// e derrubava a busca inteira (ex.: perfil sem acesso a um objeto interno não
// achava nada). Agora o objeto sem leitura é pulado antes da consulta.
// Mesma regra do `validateOperationIsPermittedOrThrow` para 'select': objeto
// de sistema (exceto workspaceMember) não é checado; os demais exigem
// canReadObjectRecords.
export const canSearchObjectRecords = ({
  flatObjectMetadata,
  objectRecordsPermissions,
  rolePermissionConfig,
}: {
  flatObjectMetadata: Pick<
    FlatObjectMetadata,
    'id' | 'isSystem' | 'universalIdentifier'
  >;
  objectRecordsPermissions: ObjectsPermissions | undefined;
  rolePermissionConfig: RolePermissionConfig | undefined;
}): boolean => {
  if (
    rolePermissionConfig !== undefined &&
    'shouldBypassPermissionChecks' in rolePermissionConfig &&
    rolePermissionConfig.shouldBypassPermissionChecks === true
  ) {
    return true;
  }

  const isPermissionChecked =
    flatObjectMetadata.isSystem !== true ||
    flatObjectMetadata.universalIdentifier ===
      WORKSPACE_MEMBER_OBJECT_UNIVERSAL_IDENTIFIER;

  if (!isPermissionChecked) {
    return true;
  }

  return (
    objectRecordsPermissions?.[flatObjectMetadata.id]?.canReadObjectRecords ===
    true
  );
};
