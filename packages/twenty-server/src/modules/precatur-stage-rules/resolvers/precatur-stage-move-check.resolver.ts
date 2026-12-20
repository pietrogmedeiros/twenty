import { UseGuards } from '@nestjs/common';
import { Args, Query } from '@nestjs/graphql';

import GraphQLJSON from 'graphql-type-json';

import { CoreResolver } from 'src/engine/api/graphql/graphql-config/decorators/core-resolver.decorator';
import { UUIDScalarType } from 'src/engine/api/graphql/workspace-schema-builder/graphql-types/scalars';
import { getWorkspaceAuthContext } from 'src/engine/core-modules/auth/storage/workspace-auth-context.storage';
import { CustomPermissionGuard } from 'src/engine/guards/custom-permission.guard';
import { WorkspaceAuthGuard } from 'src/engine/guards/workspace-auth.guard';
import { PrecaturStageMoveCheckService } from 'src/modules/precatur-stage-rules/services/precatur-stage-move-check.service';
import { type PrecaturStageMoveCheck } from 'src/modules/precatur-stage-rules/types/precatur-stage-move-check.type';

// Precatur: o que falta para o registro entrar na etapa (pop-up da tela).
// Só leitura: não muda nada.
@UseGuards(WorkspaceAuthGuard, CustomPermissionGuard)
@CoreResolver()
export class PrecaturStageMoveCheckResolver {
  constructor(
    private readonly precaturStageMoveCheckService: PrecaturStageMoveCheckService,
  ) {}

  @Query(() => GraphQLJSON, { nullable: true })
  async precaturStageMoveCheck(
    @Args('objectNameSingular', { type: () => String })
    objectNameSingular: string,
    @Args('recordId', { type: () => UUIDScalarType }) recordId: string,
    @Args('stageFieldName', { type: () => String }) stageFieldName: string,
    @Args('stageValue', { type: () => String }) stageValue: string,
  ): Promise<PrecaturStageMoveCheck | null> {
    return this.precaturStageMoveCheckService.check({
      authContext: getWorkspaceAuthContext(),
      objectNameSingular,
      recordId,
      stageFieldName,
      stageValue,
    });
  }
}
