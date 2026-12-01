import { Injectable, Logger } from '@nestjs/common';

import { GlobalWorkspaceOrmManager } from 'src/engine/twenty-orm/global-workspace-datasource/global-workspace-orm.manager';
import { buildSystemAuthContext } from 'src/engine/twenty-orm/utils/build-system-auth-context.util';
import { PRECATUR_MIGRATION_MODE } from 'src/modules/precatur-migration-mode/constants/precatur-migration-mode.constants';
import { isPrecaturMigrationModeActive } from 'src/modules/precatur-migration-mode/utils/is-precatur-migration-mode-active.util';

type SettingRecord = {
  id: string;
  chave: string | null;
  valor: unknown;
  updatedAt: string;
};

@Injectable()
export class PrecaturMigrationModeService {
  private readonly logger = new Logger(PrecaturMigrationModeService.name);
  private readonly cache = new Map<
    string,
    { isActive: boolean; checkedAt: number }
  >();

  constructor(
    private readonly globalWorkspaceOrmManager: GlobalWorkspaceOrmManager,
  ) {}

  async isActive(workspaceId: string): Promise<boolean> {
    const cached = this.cache.get(workspaceId);

    if (
      cached !== undefined &&
      Date.now() - cached.checkedAt < PRECATUR_MIGRATION_MODE.cacheTtlMs
    ) {
      return cached.isActive;
    }

    const isActive = await this.readSetting(workspaceId);

    this.cache.set(workspaceId, { isActive, checkedAt: Date.now() });

    if (isActive && cached?.isActive !== true) {
      this.logger.log(
        `Modo migração ativo no workspace ${workspaceId}: automações e travas Precatur pausadas`,
      );
    }

    return isActive;
  }

  private async readSetting(workspaceId: string): Promise<boolean> {
    try {
      return await this.globalWorkspaceOrmManager.executeInWorkspaceContext(
        async () => {
          const repository =
            await this.globalWorkspaceOrmManager.getRepository<SettingRecord>(
              workspaceId,
              PRECATUR_MIGRATION_MODE.settingsObjectName,
              { shouldBypassPermissionChecks: true },
            );
          // Vale a gravação mais recente, como nas outras configurações
          const setting = await repository.findOne({
            where: { chave: PRECATUR_MIGRATION_MODE.settingKey },
            order: { updatedAt: 'DESC' },
          });

          return isPrecaturMigrationModeActive(setting?.valor, new Date());
        },
        buildSystemAuthContext(workspaceId),
      );
    } catch {
      // Workspace sem configuracaoPrecatur (ex.: Filial Salvador): modo desligado
      return false;
    }
  }
}
