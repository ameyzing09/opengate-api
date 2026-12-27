import 'reflect-metadata';
import cookie from '@fastify/cookie';
import multipart from '@fastify/multipart';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { Logger } from 'nestjs-pino';
import { AppModule } from './app.module.js';
import { GlobalHttpExceptionFilter } from './common/filters/http-exception.filter.js';
import { ApiVersionInterceptor } from './common/interceptors/api-version.interceptor.js';
import { MAX_KYC_BYTES } from './infrastructure/storage/kyc-upload.validator.js';
import { getAppVersion } from './common/version/get-app-version.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
    { bufferLogs: true },
  );

  await app.register(cookie);
  await app.register(multipart, {
    limits: { fileSize: MAX_KYC_BYTES, files: 1, fields: 10 },
  });
  app.useLogger(app.get(Logger));
  app.useGlobalFilters(new GlobalHttpExceptionFilter());
  app.useGlobalInterceptors(new ApiVersionInterceptor());
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const swaggerConfig = new DocumentBuilder()
    .setTitle('OpenGate API')
    .setDescription('Society gate & operations API')
    .setVersion(getAppVersion())
    .build();
  const document = SwaggerModule.createDocument(app, swaggerConfig);
  SwaggerModule.setup('docs', app, document);

  const port = Number(process.env.PORT ?? 3000);
  const version = getAppVersion();
  await app.listen(port, '0.0.0.0');
  app.get(Logger).log(`OpenGate API listening on 0.0.0.0:${port} version=${version}`);
}

await bootstrap();