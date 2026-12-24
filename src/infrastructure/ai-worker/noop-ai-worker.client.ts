import { Injectable } from '@nestjs/common';
import {
  AiWorkerStatus,
  IAiWorkerClient,
} from '../../common/interfaces/ai-worker.interface.js';

@Injectable()
export class NoOpAiWorkerClient implements IAiWorkerClient {
  getStatus(): Promise<AiWorkerStatus> {
    const enabled = process.env.AI_WORKER_ENABLED === 'true';
    if (!enabled) {
      return Promise.resolve('disabled');
    }
    return Promise.resolve('degraded');
  }
}