import { type WorkspaceAuthContext } from 'src/engine/core-modules/auth/types/workspace-auth-context.type';
import { PrecaturHonorariosDealCreateManyPreQueryHook } from 'src/modules/precatur-honorarios/query-hooks/precatur-honorarios-deal.create-many.pre-query-hook';
import { PrecaturHonorariosDealCreateOnePreQueryHook } from 'src/modules/precatur-honorarios/query-hooks/precatur-honorarios-deal.create-one.pre-query-hook';
import { PrecaturHonorariosDealUpdateManyPreQueryHook } from 'src/modules/precatur-honorarios/query-hooks/precatur-honorarios-deal.update-many.pre-query-hook';
import { PrecaturHonorariosDealUpdateOnePreQueryHook } from 'src/modules/precatur-honorarios/query-hooks/precatur-honorarios-deal.update-one.pre-query-hook';
import { type PrecaturMigrationModeService } from 'src/modules/precatur-migration-mode/services/precatur-migration-mode.service';

const FEES = {
  analiseHonorariosValor: { amountMicros: 1, currencyCode: 'BRL' },
};

const auth = (type: WorkspaceAuthContext['type']) =>
  ({ type, workspace: { id: 'ws' } }) as unknown as WorkspaceAuthContext;

const migration = (isActive: boolean) =>
  ({
    isActive: jest.fn().mockResolvedValue(isActive),
  }) as unknown as PrecaturMigrationModeService;

// Os 4 hooks do negócio, cada um com o formato do seu payload
const HOOKS = [
  {
    name: 'createOne',
    build: (service: PrecaturMigrationModeService) =>
      new PrecaturHonorariosDealCreateOnePreQueryHook(service),
    payload: (data: Record<string, unknown>) => ({ data }),
  },
  {
    name: 'createMany',
    build: (service: PrecaturMigrationModeService) =>
      new PrecaturHonorariosDealCreateManyPreQueryHook(service),
    payload: (data: Record<string, unknown>) => ({
      data: [{ name: 'x' }, data],
    }),
  },
  {
    name: 'updateOne',
    build: (service: PrecaturMigrationModeService) =>
      new PrecaturHonorariosDealUpdateOnePreQueryHook(service),
    payload: (data: Record<string, unknown>) => ({ id: 'deal-1', data }),
  },
  {
    name: 'updateMany',
    build: (service: PrecaturMigrationModeService) =>
      new PrecaturHonorariosDealUpdateManyPreQueryHook(service),
    payload: (data: Record<string, unknown>) => ({ filter: {}, data }),
  },
];

describe('precatur-honorarios deal hooks', () => {
  for (const { name, build, payload } of HOOKS) {
    describe(name, () => {
      it('should refuse workflows and AI agents writing the fees on the deal', async () => {
        await expect(
          build(migration(false)).execute(
            auth('application'),
            'negociacao',
            payload(FEES) as never,
          ),
        ).rejects.toThrow('analiseHonorariosValor');
      });

      it('should let people (closer) write the fees on the deal', async () => {
        await expect(
          build(migration(false)).execute(
            auth('user'),
            'negociacao',
            payload(FEES) as never,
          ),
        ).resolves.toBeDefined();
      });

      it('should let workflows write the other deal fields', async () => {
        await expect(
          build(migration(false)).execute(
            auth('application'),
            'negociacao',
            payload({ name: 'ok' }) as never,
          ),
        ).resolves.toBeDefined();
      });

      it('should not check in migration mode', async () => {
        await expect(
          build(migration(true)).execute(
            auth('application'),
            'negociacao',
            payload(FEES) as never,
          ),
        ).resolves.toBeDefined();
      });
    });
  }
});
