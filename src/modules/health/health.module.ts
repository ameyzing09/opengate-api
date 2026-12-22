import { Module } from '@nestjs/common';
import { AiWorkerModule } from '../../infrastructure/ai-worker/ai-worker.module.js';
import { HealthController } from './health.controller.js';
import { HealthRepository } from './health.repository.js';
import { HealthService } from './health.service.js';

@Module({
  imports: [AiWorkerModule],
  controllers: [HealthController],
  providers: [HealthService, HealthRepository],
})
export class HealthModule {}