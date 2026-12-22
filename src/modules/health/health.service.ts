import { Inject, Injectable } from '@nestjs/common';
import {
  AI_WORKER_CLIENT,
  type IAiWorkerClient,
} from '../../common/interfaces/ai-worker.interface.js';
import { HealthRepository } from './health.repository.js';

export type HealthReport = {
  status: 'ok' | 'degraded';
  postgres: 'up' | 'down';
  aiWorker: 'disabled' | 'online' | 'degraded';
};

@Injectable()
export class HealthService {
  constructor(
    private readonly healthRepository: HealthRepository,
    @Inject(AI_WORKER_CLIENT)
    private readonly aiWorker: IAiWorkerClient,
  ) {}

  async getHealth(): Promise<HealthReport> {
    const [dbOk, aiWorker] = await Promise.all([
      this.healthRepository.isDatabaseHealthy(),
      this.aiWorker.getStatus(),
    ]);
    const postgres = dbOk ? 'up' : 'down';
    const status = dbOk ? 'ok' : 'degraded';
    return { status, postgres, aiWorker };
  }
}