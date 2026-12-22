export type AiWorkerStatus = 'disabled' | 'online' | 'degraded';

export interface IAiWorkerClient {
  getStatus(): Promise<AiWorkerStatus>;
}

export const AI_WORKER_CLIENT = Symbol('IAiWorkerClient');