import { Module } from '@nestjs/common';
import { AI_WORKER_CLIENT } from '../../common/interfaces/ai-worker.interface.js';
import { NoOpAiWorkerClient } from './noop-ai-worker.client.js';

@Module({
  providers: [
    NoOpAiWorkerClient,
    { provide: AI_WORKER_CLIENT, useExisting: NoOpAiWorkerClient },
  ],
  exports: [AI_WORKER_CLIENT, NoOpAiWorkerClient],
})
export class AiWorkerModule {}