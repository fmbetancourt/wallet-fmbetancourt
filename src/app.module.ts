import { type DynamicModule, Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from './shared/infrastructure/config/config.module';
import type { AppConfig } from './shared/infrastructure/config/env.schema';

// Root composition: receives the validated configuration from bootstrap.
@Module({})
export class AppModule {
  public static forRoot(config: AppConfig): DynamicModule {
    return {
      module: AppModule,
      imports: [ConfigModule.forRoot(config)],
      controllers: [AppController],
      providers: [AppService],
    };
  }
}
