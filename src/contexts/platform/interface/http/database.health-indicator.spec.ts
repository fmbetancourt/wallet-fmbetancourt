import { HealthIndicatorService } from '@nestjs/terminus';
import { Test } from '@nestjs/testing';
import { CheckReadinessUseCase } from '../../application/check-readiness.use-case';
import type { ProbeResult } from '../../application/ports/database-probe.port';
import { DatabaseHealthIndicator } from './database.health-indicator';

async function createIndicator(
  result: ProbeResult,
): Promise<DatabaseHealthIndicator> {
  const moduleRef = await Test.createTestingModule({
    providers: [
      HealthIndicatorService,
      DatabaseHealthIndicator,
      {
        provide: CheckReadinessUseCase,
        useValue: new CheckReadinessUseCase({
          ping: () => Promise.resolve(result),
        }),
      },
    ],
  }).compile();
  return moduleRef.get(DatabaseHealthIndicator);
}

describe('DatabaseHealthIndicator', () => {
  it('reports "up" with the probe latency', async () => {
    const indicator = await createIndicator({ status: 'up', latencyMs: 7 });

    await expect(indicator.isHealthy()).resolves.toEqual({
      database: { status: 'up', latencyMs: 7 },
    });
  });

  it('reports "down" with only the closed reason', async () => {
    const indicator = await createIndicator({
      status: 'down',
      reason: 'timeout',
    });

    await expect(indicator.isHealthy()).resolves.toEqual({
      database: { status: 'down', reason: 'timeout' },
    });
  });
});
