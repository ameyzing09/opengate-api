import { Inject, Injectable } from '@nestjs/common';
import {
  AI_WORKER_CLIENT,
  type IAiWorkerClient,
} from '../../common/interfaces/ai-worker.interface.js';
import {
  withApiVersion,
  type WithApiVersion,
} from '../../common/version/with-api-version.js';
import { HealthRepository } from './health.repository.js';

export type HealthReportCore = {
  status: 'ok' | 'degraded';
  postgres: 'up' | 'down';
  aiWorker: 'disabled' | 'online' | 'degraded';
};

export type HealthReport = WithApiVersion<HealthReportCore>;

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
    return withApiVersion({ status, postgres, aiWorker });
  }
}