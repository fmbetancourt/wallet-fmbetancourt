import { Module } from '@nestjs/common';
import { TerminusModule } from '@nestjs/terminus';
import { APP_CONFIG } from '../../shared/infrastructure/config/config.tokens';
import type { AppConfig } from '../../shared/infrastructure/config/env.schema';
import { CheckReadinessUseCase } from './application/check-readiness.use-case';
import {
  DATABASE_PROBE,
  type DatabaseProbePort,
} from './application/ports/database-probe.port';
import { MongoDatabaseProbe } from './infrastructure/mongo-database-probe.adapter';
import { DatabaseHealthIndicator } from './interface/http/database.health-indicator';
import { HealthController } from './interface/http/health.controller';

// Composition root for the platform context: binds ports to adapters, holds no logic.
@Module({
  imports: [TerminusModule.forRoot({ errorLogStyle: 'json' })],
  controllers: [HealthController],
  providers: [
    {
      provide: DATABASE_PROBE,
      useFactory: (config: AppConfig): DatabaseProbePort =>
        new MongoDatabaseProbe(config),
      inject: [APP_CONFIG],
    },
    {
      provide: CheckReadinessUseCase,
      useFactory: (probe: DatabaseProbePort) =>
        new CheckReadinessUseCase(probe),
      inject: [DATABASE_PROBE],
    },
    DatabaseHealthIndicator,
  ],
})
export class PlatformModule {}
