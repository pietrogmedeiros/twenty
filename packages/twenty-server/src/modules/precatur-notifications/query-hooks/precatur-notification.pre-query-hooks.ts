import { type WorkspacePreQueryHookInstance } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/interfaces/workspace-query-hook.interface';
import {
  type CreateManyResolverArgs,
  type CreateOneResolverArgs,
  type DeleteManyResolverArgs,
  type DeleteOneResolverArgs,
  type DestroyManyResolverArgs,
  type DestroyOneResolverArgs,
  type FindManyResolverArgs,
  type FindOneResolverArgs,
  type GroupByResolverArgs,
  type RestoreManyResolverArgs,
  type RestoreOneResolverArgs,
  type UpdateManyResolverArgs,
  type UpdateOneResolverArgs,
} from 'src/engine/api/graphql/workspace-resolver-builder/interfaces/workspace-resolvers-builder.interface';

import { WorkspaceQueryHook } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/decorators/workspace-query-hook.decorator';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PrecaturNotificationAccessGuardService } from 'src/modules/precatur-notifications/services/precatur-notification-access-guard.service';

// Precatur: travas do sino (ver PrecaturNotificationAccessGuardService)

@WorkspaceQueryHook(`notificacao.findMany`)
export class PrecaturNotificationFindManyPreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: FindManyResolverArgs,
  ): Promise<FindManyResolverArgs> {
    this.guard.restrictToRecipient(authContext, payload);

    return payload;
  }
}

@WorkspaceQueryHook(`notificacao.findOne`)
export class PrecaturNotificationFindOnePreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: FindOneResolverArgs,
  ): Promise<FindOneResolverArgs> {
    this.guard.restrictToRecipient(authContext, payload);

    return payload;
  }
}

@WorkspaceQueryHook(`notificacao.groupBy`)
export class PrecaturNotificationGroupByPreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: GroupByResolverArgs,
  ): Promise<GroupByResolverArgs> {
    this.guard.restrictToRecipient(authContext, payload);

    return payload;
  }
}

@WorkspaceQueryHook(`notificacao.createOne`)
export class PrecaturNotificationCreateOnePreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: CreateOneResolverArgs,
  ): Promise<CreateOneResolverArgs> {
    this.guard.refuseCreate(authContext);

    return payload;
  }
}

@WorkspaceQueryHook(`notificacao.createMany`)
export class PrecaturNotificationCreateManyPreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: CreateManyResolverArgs,
  ): Promise<CreateManyResolverArgs> {
    this.guard.refuseCreate(authContext);

    return payload;
  }
}

@WorkspaceQueryHook(`notificacao.updateOne`)
export class PrecaturNotificationUpdateOnePreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: UpdateOneResolverArgs,
  ): Promise<UpdateOneResolverArgs> {
    this.guard.prepareUpdateData(authContext, payload.data);
    await this.guard.validateOwnRecord(authContext, payload.id, false);

    return payload;
  }
}

@WorkspaceQueryHook(`notificacao.updateMany`)
export class PrecaturNotificationUpdateManyPreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: UpdateManyResolverArgs,
  ): Promise<UpdateManyResolverArgs> {
    this.guard.prepareUpdateData(authContext, payload.data);
    this.guard.restrictToRecipient(authContext, payload);

    return payload;
  }
}

@WorkspaceQueryHook(`notificacao.deleteOne`)
export class PrecaturNotificationDeleteOnePreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: DeleteOneResolverArgs,
  ): Promise<DeleteOneResolverArgs> {
    await this.guard.validateOwnRecord(authContext, payload.id, false);

    return payload;
  }
}

@WorkspaceQueryHook(`notificacao.deleteMany`)
export class PrecaturNotificationDeleteManyPreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: DeleteManyResolverArgs,
  ): Promise<DeleteManyResolverArgs> {
    this.guard.restrictToRecipient(authContext, payload);

    return payload;
  }
}

@WorkspaceQueryHook(`notificacao.destroyOne`)
export class PrecaturNotificationDestroyOnePreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: DestroyOneResolverArgs,
  ): Promise<DestroyOneResolverArgs> {
    await this.guard.validateOwnRecord(authContext, payload.id, true);

    return payload;
  }
}

@WorkspaceQueryHook(`notificacao.destroyMany`)
export class PrecaturNotificationDestroyManyPreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: DestroyManyResolverArgs,
  ): Promise<DestroyManyResolverArgs> {
    this.guard.restrictToRecipient(authContext, payload);

    return payload;
  }
}

@WorkspaceQueryHook(`notificacao.restoreOne`)
export class PrecaturNotificationRestoreOnePreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: RestoreOneResolverArgs,
  ): Promise<RestoreOneResolverArgs> {
    await this.guard.validateOwnRecord(authContext, payload.id, true);

    return payload;
  }
}

@WorkspaceQueryHook(`notificacao.restoreMany`)
export class PrecaturNotificationRestoreManyPreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(private readonly guard: PrecaturNotificationAccessGuardService) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: RestoreManyResolverArgs,
  ): Promise<RestoreManyResolverArgs> {
    this.guard.restrictToRecipient(authContext, payload);

    return payload;
  }
}

export const PRECATUR_NOTIFICATION_PRE_QUERY_HOOKS = [
  PrecaturNotificationFindManyPreQueryHook,
  PrecaturNotificationFindOnePreQueryHook,
  PrecaturNotificationGroupByPreQueryHook,
  PrecaturNotificationCreateOnePreQueryHook,
  PrecaturNotificationCreateManyPreQueryHook,
  PrecaturNotificationUpdateOnePreQueryHook,
  PrecaturNotificationUpdateManyPreQueryHook,
  PrecaturNotificationDeleteOnePreQueryHook,
  PrecaturNotificationDeleteManyPreQueryHook,
  PrecaturNotificationDestroyOnePreQueryHook,
  PrecaturNotificationDestroyManyPreQueryHook,
  PrecaturNotificationRestoreOnePreQueryHook,
  PrecaturNotificationRestoreManyPreQueryHook,
];
