import { ConsoleLogger, Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import {
  type AppConfig,
  ConfigValidationError,
  loadConfig,
} from './shared/infrastructure/config/env.schema';

const logger = new ConsoleLogger('Bootstrap', { json: true });

function readConfig(): AppConfig {
  try {
    return loadConfig(process.env);
  } catch (error: unknown) {
    if (error instanceof ConfigValidationError) {
      // Only key names and reasons are logged; values may be secrets.
      logger.error(error.message);
      process.exit(1);
    }
    throw error;
  }
}

async function bootstrap(): Promise<void> {
  const config = readConfig();
  // Structured JSON logs from the first framework message (constitution VII).
  Logger.overrideLogger(new ConsoleLogger({ json: true }));
  const app = await NestFactory.create(AppModule.forRoot(config));
  app.enableShutdownHooks();
  await app.listen(config.port);
}

void bootstrap();
