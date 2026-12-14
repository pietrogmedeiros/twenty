import { type WorkspacePreQueryHookInstance } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/interfaces/workspace-query-hook.interface';
import { type CreateManyResolverArgs } from 'src/engine/api/graphql/workspace-resolver-builder/interfaces/workspace-resolvers-builder.interface';

import { WorkspaceQueryHook } from 'src/engine/api/graphql/workspace-query-runner/workspace-query-hook/decorators/workspace-query-hook.decorator';
import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PrecaturChatMessageEditGuardService } from 'src/modules/precatur-chat/services/precatur-chat-message-edit-guard.service';

@WorkspaceQueryHook(`mensagemChat.createMany`)
export class PrecaturChatMessageCreateManyPreQueryHook implements WorkspacePreQueryHookInstance {
  constructor(
    private readonly precaturChatMessageEditGuardService: PrecaturChatMessageEditGuardService,
  ) {}

  async execute(
    authContext: WorkspaceAuthContext,
    _objectName: string,
    payload: CreateManyResolverArgs,
  ): Promise<CreateManyResolverArgs> {
    await this.precaturChatMessageEditGuardService.prepareCreate({
      authContext,
      records: payload.data,
      upsert: payload.upsert,
    });

    return payload;
  }
}
