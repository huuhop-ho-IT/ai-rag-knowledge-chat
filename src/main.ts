import { NestFactory } from '@nestjs/core';
import { Logger, ValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestExpressApplication } from '@nestjs/platform-express';
import { SwaggerModule, DocumentBuilder } from '@nestjs/swagger';
import { join } from 'path';
import { AppModule } from './app.module';
import { AppConfig } from './config/configuration';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  const configService = app.get(ConfigService<AppConfig, true>);

  app.useStaticAssets(join(__dirname, '..', 'public'));
  app.enableCors({ origin: configService.get('corsOrigin', { infer: true }) });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.enableShutdownHooks();

  const swaggerConfig = new DocumentBuilder()
    .setTitle('AI Customer Support Gateway')
    .setDescription('RAG-powered support chat API. See the project README for architecture and usage walkthrough.')
    .setVersion('1.0')
    .addServer('http://localhost:3002', 'Local development')
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('api/docs', app, document);

  const port = configService.get('port', { infer: true });
  await app.listen(port);
  Logger.log(`AI Support Gateway listening on port ${port} (LLM_PROVIDER=${configService.get('llmProvider', { infer: true })})`, 'Bootstrap');
  Logger.log(`Demo UI: http://localhost:${port}/`, 'Bootstrap');
  Logger.log(`Swagger docs: http://localhost:${port}/api/docs`, 'Bootstrap');
}

bootstrap();
