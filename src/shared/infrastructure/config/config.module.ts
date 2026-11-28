import { type DynamicModule, Module } from '@nestjs/common';
import { APP_CONFIG } from './config.tokens';
import type { AppConfig } from './env.schema';

// Exposes an already-validated AppConfig globally. Validation happens before the
// Nest application is created, so a bad environment never reaches module wiring.
@Module({})
export class ConfigModule {
  public static forRoot(config: AppConfig): DynamicModule {
    return {
      module: ConfigModule,
      global: true,
      providers: [{ provide: APP_CONFIG, useValue: config }],
      exports: [APP_CONFIG],
    };
  }
}
