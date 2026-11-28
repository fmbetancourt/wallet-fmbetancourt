import { type DynamicModule, Module } from '@nestjs/common';
import { PlatformModule } from './contexts/platform/platform.module';
import { ConfigModule } from './shared/infrastructure/config/config.module';
import type { AppConfig } from './shared/infrastructure/config/env.schema';

// Root composition: receives the validated configuration from bootstrap.
@Module({})
export class AppModule {
  public static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [ConfigModule.forRoot(config), PlatformModule],
    };
  }
}
