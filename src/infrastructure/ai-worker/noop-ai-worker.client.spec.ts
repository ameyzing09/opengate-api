import { afterEach, describe, expect, it } from 'vitest';
import { NoOpAiWorkerClient } from './noop-ai-worker.client.js';

describe('NoOpAiWorkerClient', () => {
  const original = process.env.AI_WORKER_ENABLED;

  afterEach(() => {
    process.env.AI_WORKER_ENABLED = original;
  });

  it('returns disabled when AI_WORKER_ENABLED=false', async () => {
    process.env.AI_WORKER_ENABLED = 'false';
    const client = new NoOpAiWorkerClient();
    await expect(client.getStatus()).resolves.toBe('disabled');
  });
});