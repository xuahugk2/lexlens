import { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module';
import { ApiExceptionFilter } from './common/api-exception.filter';
import { allowedHosts, originProtection } from './common/origin-protection';
import { createValidationPipe } from './common/validation.pipe';
import { AppConfig } from './config/app-config';
import { serveFrontend } from './static-frontend';

export async function createApp(config: AppConfig): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule.forRoot(config), {
    logger: ['error', 'warn', 'log'],
    abortOnError: false,
  });
  app.use(originProtection(allowedHosts(config)));
  app.setGlobalPrefix('api');
  app.useGlobalFilters(new ApiExceptionFilter());
  app.useGlobalPipes(createValidationPipe());
  const doc = SwaggerModule.createDocument(
    app,
    new DocumentBuilder().setTitle('LexLens API').setVersion('0.1.0').build(),
  );
  SwaggerModule.setup('api/docs', app, doc);
  serveFrontend(app, config.frontendDist);
  return app;
}
