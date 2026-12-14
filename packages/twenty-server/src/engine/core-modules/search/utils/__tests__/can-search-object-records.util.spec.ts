import { STANDARD_OBJECTS } from 'twenty-shared/metadata';
import { type ObjectsPermissions } from 'twenty-shared/types';

import { canSearchObjectRecords } from 'src/engine/core-modules/search/utils/can-search-object-records.util';

const CUSTOM_OBJECT = {
  id: 'object-custom',
  isSystem: false,
  universalIdentifier: 'custom-universal-identifier',
};

const SYSTEM_OBJECT = {
  id: 'object-system',
  isSystem: true,
  universalIdentifier: 'system-universal-identifier',
};

const WORKSPACE_MEMBER_OBJECT = {
  id: 'object-workspace-member',
  isSystem: true,
  universalIdentifier: STANDARD_OBJECTS.workspaceMember.universalIdentifier,
};

const buildPermissions = (
  canReadByObjectId: Record<string, boolean>,
): ObjectsPermissions =>
  Object.fromEntries(
    Object.entries(canReadByObjectId).map(([objectId, canRead]) => [
      objectId,
      {
        canReadObjectRecords: canRead,
        canUpdateObjectRecords: false,
        canSoftDeleteObjectRecords: false,
        canDestroyObjectRecords: false,
        restrictedFields: {},
        rowLevelPermissionPredicates: [],
        rowLevelPermissionPredicateGroups: [],
      },
    ]),
  ) as unknown as ObjectsPermissions;

const ROLE_CONFIG = { intersectionOf: ['role-id'] };

describe('canSearchObjectRecords', () => {
  it('pula objeto sem leitura para o perfil', () => {
    expect(
      canSearchObjectRecords({
        flatObjectMetadata: CUSTOM_OBJECT,
        objectRecordsPermissions: buildPermissions({ 'object-custom': false }),
        rolePermissionConfig: ROLE_CONFIG,
      }),
    ).toBe(false);
  });

  it('pula objeto que não aparece nas permissões do perfil', () => {
    expect(
      canSearchObjectRecords({
        flatObjectMetadata: CUSTOM_OBJECT,
        objectRecordsPermissions: buildPermissions({}),
        rolePermissionConfig: ROLE_CONFIG,
      }),
    ).toBe(false);
  });

  it('busca no objeto com leitura', () => {
    expect(
      canSearchObjectRecords({
        flatObjectMetadata: CUSTOM_OBJECT,
        objectRecordsPermissions: buildPermissions({ 'object-custom': true }),
        rolePermissionConfig: ROLE_CONFIG,
      }),
    ).toBe(true);
  });

  it('busca em tudo quando as permissões são ignoradas (sistema)', () => {
    expect(
      canSearchObjectRecords({
        flatObjectMetadata: CUSTOM_OBJECT,
        objectRecordsPermissions: buildPermissions({}),
        rolePermissionConfig: { shouldBypassPermissionChecks: true },
      }),
    ).toBe(true);
  });

  it('objeto de sistema não é checado, como na leitura normal', () => {
    expect(
      canSearchObjectRecords({
        flatObjectMetadata: SYSTEM_OBJECT,
        objectRecordsPermissions: buildPermissions({}),
        rolePermissionConfig: ROLE_CONFIG,
      }),
    ).toBe(true);
  });

  it('workspaceMember é checado mesmo sendo de sistema', () => {
    expect(
      canSearchObjectRecords({
        flatObjectMetadata: WORKSPACE_MEMBER_OBJECT,
        objectRecordsPermissions: buildPermissions({
          'object-workspace-member': false,
        }),
        rolePermissionConfig: ROLE_CONFIG,
      }),
    ).toBe(false);
  });

  it('sem perfil e sem permissões, pula o objeto', () => {
    expect(
      canSearchObjectRecords({
        flatObjectMetadata: CUSTOM_OBJECT,
        objectRecordsPermissions: undefined,
        rolePermissionConfig: undefined,
      }),
    ).toBe(false);
  });
});
