import { Injectable } from '@nestjs/common';

import { IsNull, Not } from 'typeorm';

import { getFlatFieldsFromFlatObjectMetadata } from 'src/engine/api/graphql/workspace-schema-builder/utils/get-flat-fields-for-flat-object-metadata.util';
import { WorkspaceManyOrAllFlatEntityMapsCacheService } from 'src/engine/metadata-modules/flat-entity/services/workspace-many-or-all-flat-entity-maps-cache.service';
import { type FlatObjectMetadata } from 'src/engine/metadata-modules/flat-object-metadata/types/flat-object-metadata.type';
import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildPrecaturActorAuthContext } from 'src/modules/precatur-actor/utils/build-precatur-actor.util';
import {
  PRECATUR_CONTACT_DATE_FIELD_NAME,
  PRECATUR_CONTACT_DONE_FIELD_NAME,
} from 'src/modules/precatur-contact-date/constants/precatur-contact-date.constants';
import { type PrecaturContactDateChange } from 'src/modules/precatur-contact-date/utils/get-precatur-contact-date-changes.util';

// Precatur: preenche/apaga "Data do contato" quando "Contato realizado" muda
@Injectable()
export class PrecaturContactDateService {
  constructor(
    private readonly flatEntityMapsCacheService: WorkspaceManyOrAllFlatEntityMapsCacheService,
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
  ) {}

  async applyChanges({
    workspaceId,
    objectMetadata,
    changes,
    actorMemberId,
  }: {
    workspaceId: string;
    objectMetadata: FlatObjectMetadata;
    changes: PrecaturContactDateChange[];
    // Quem marcou: a data vai para o histórico em nome dessa pessoa
    actorMemberId?: string | null;
  }) {
    if (
      changes.length === 0 ||
      !(await this.hasContactDateFields(workspaceId, objectMetadata))
    ) {
      return;
    }

    await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
      async () => {
        const repository = await this.globalWorkspaceOrmManager.getRepository<
          Record<string, unknown>
        >(workspaceId, objectMetadata.nameSingular, {
          shouldBypassPermissionChecks: true,
        });

        // A condição repete o estado esperado: se alguém mudou o registro de
        // novo antes daqui (desmarcou, ou pôs a data à mão), nada é gravado
        for (const change of changes) {
          if (change.action === 'stamp') {
            await repository.update(
              {
                id: change.recordId,
                [PRECATUR_CONTACT_DONE_FIELD_NAME]: true,
                [PRECATUR_CONTACT_DATE_FIELD_NAME]: IsNull(),
              },
              { [PRECATUR_CONTACT_DATE_FIELD_NAME]: change.at.toISOString() },
            );
          } else {
            await repository.update(
              {
                id: change.recordId,
                [PRECATUR_CONTACT_DONE_FIELD_NAME]: false,
                [PRECATUR_CONTACT_DATE_FIELD_NAME]: Not(IsNull()),
              },
              { [PRECATUR_CONTACT_DATE_FIELD_NAME]: null },
            );
          }
        }
      },
      buildPrecaturActorAuthContext(workspaceId, actorMemberId),
    );
  }

  private async hasContactDateFields(
    workspaceId: string,
    objectMetadata: FlatObjectMetadata,
  ) {
    const { flatFieldMetadataMaps } =
      await this.flatEntityMapsCacheService.getOrRecomputeManyOrAllFlatEntityMaps(
        { workspaceId, flatMapsKeys: ['flatFieldMetadataMaps'] },
      );

    const fieldNames = new Set(
      getFlatFieldsFromFlatObjectMetadata(
        objectMetadata,
        flatFieldMetadataMaps,
      ).map((field) => field.name),
    );

    return (
      fieldNames.has(PRECATUR_CONTACT_DONE_FIELD_NAME) &&
      fieldNames.has(PRECATUR_CONTACT_DATE_FIELD_NAME)
    );
  }
}
