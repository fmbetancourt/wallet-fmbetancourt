import { describeDatabaseProbeContract } from '../../../../test/contract/database-probe.contract';
import { CheckReadinessUseCase } from './check-readiness.use-case';
import type {
  DatabaseProbePort,
  ProbeResult,
} from './ports/database-probe.port';

class FakeDatabaseProbe implements DatabaseProbePort {
  public constructor(private readonly result: ProbeResult) {}

  public ping(): Promise<ProbeResult> {
    return Promise.resolve(this.result);
  }
}

describe('CheckReadinessUseCase', () => {
  it('is ready when the database probe is up', async () => {
    const useCase = new CheckReadinessUseCase(
      new FakeDatabaseProbe({ status: 'up', latencyMs: 4 }),
    );

    await expect(useCase.execute()).resolves.toEqual({
      ready: true,
      database: { status: 'up', latencyMs: 4 },
    });
  });

  it.each(['timeout', 'unreachable', 'error'] as const)(
    'is not ready and keeps the "%s" reason when the probe is down',
    async (reason) => {
      const useCase = new CheckReadinessUseCase(
        new FakeDatabaseProbe({ status: 'down', reason }),
      );

      await expect(useCase.execute()).resolves.toEqual({
        ready: false,
        database: { status: 'down', reason },
      });
    },
  );
});

describeDatabaseProbeContract('in-memory fake', {
  'reachable database': {
    expectedStatus: 'up',
    create: () => new FakeDatabaseProbe({ status: 'up', latencyMs: 2 }),
  },
  'unreachable database': {
    expectedStatus: 'down',
    create: () =>
      new FakeDatabaseProbe({ status: 'down', reason: 'unreachable' }),
  },
});
