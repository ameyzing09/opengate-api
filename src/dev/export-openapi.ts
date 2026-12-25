import 'reflect-metadata';
import { writeFileSync } from 'node:fs';
import { stringify } from 'yaml';
import { NestFactory } from '@nestjs/core';
import {
  FastifyAdapter,
  NestFastifyApplication,
} from '@nestjs/platform-fastify';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from '../app.module.js';

async function exportOpenApi(): Promise<void> {
  const app = await NestFactory.create<NestFastifyApplication>(
    AppModule,
    new FastifyAdapter(),
    { logger: false },
  );

  const config = new DocumentBuilder()
    .setTitle('OpenGate API')
    .setDescription('Society gate & operations API')
    .setVersion('0.1.0')
    .build();
  const document = SwaggerModule.createDocument(app, config);
  writeFileSync('openapi.json', `${JSON.stringify(document, null, 2)}\n`);
  writeFileSync('openapi.yaml', stringify(document));
  await app.close();
}

exportOpenApi().catch((error: unknown) => {
  console.error('export:openapi failed', error);
  process.exit(1);
});