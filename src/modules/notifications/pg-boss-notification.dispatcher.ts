import {
  Inject,
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PgBoss } from 'pg-boss';
import type {
  INotificationDispatcher,
  NotificationPayload,
  PushDispatchTarget,
} from '../../common/interfaces/notification.interface.js';
import {
  PUSH_TRANSPORT,
  type IPushTransport,
} from '../../common/interfaces/push-transport.interface.js';
import { NotificationsRepository } from './notifications.repository.js';
import { serializePushPayload } from './push-payload.serializer.js';

const QUEUE = 'opengate-push';

type PushJob = PushDispatchTarget;

@Injectable()
export class PgBossNotificationDispatcher
  implements INotificationDispatcher, OnModuleInit, OnModuleDestroy
{
  private readonly logger = new Logger(PgBossNotificationDispatcher.name);
  private boss: PgBoss | null = null;

  constructor(
    private readonly repository: NotificationsRepository,
    @Inject(PUSH_TRANSPORT) private readonly transport: IPushTransport,
  ) {}

  async onModuleInit(): Promise<void> {
    if (process.env.PUSH_ENABLED !== 'true') {
      return;
    }
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('DATABASE_URL is required when PUSH_ENABLED=true');
    }
    this.boss = new PgBoss({ connectionString });
    await this.boss.start();
    try {
      await this.boss.createQueue(QUEUE, {
        retryLimit: 5,
        retryDelay: 2,
        retryBackoff: true,
      });
    } catch {
      this.logger.warn('push queue already exists');
    }
    await this.boss.work<PushJob>(QUEUE, async (jobs) => {
      for (const job of jobs) {
        await this.deliver(job.data);
      }
    });
  }

  async onModuleDestroy(): Promise<void> {
    if (this.boss) {
      await this.boss.stop();
      this.boss = null;
    }
  }

  async dispatch(payload: NotificationPayload): Promise<void> {
    if (payload.channel !== 'push') {
      return;
    }
    await this.enqueuePush({
      type: 'GATE_ALERT',
      userIds: [payload.recipient],
      data: payload.data,
    });
  }

  async enqueuePush(target: PushDispatchTarget): Promise<void> {
    const data = serializePushPayload({ ...target.data, type: target.type });
    if (!this.boss) {
      throw new Error('Push queue is not started');
    }
    await this.boss.send(
      QUEUE,
      { ...target, data },
      { retryLimit: 5, retryDelay: 2, retryBackoff: true },
    );
  }

  private async deliver(job: PushJob): Promise<void> {
    const data = serializePushPayload({ ...job.data, type: job.type });
    const devices = await this.repository.listActiveByUserIds(
      job.userIds,
      job.excludeUserId,
    );
    const results = await this.transport.sendBatch(
      devices.map((device) => ({
        token: device.pushToken,
        platform: device.platform,
        data,
      })),
    );
    for (const result of results) {
      if (result.invalid) {
        await this.repository.revokeByToken(result.token);
      }
    }
    this.logger.log(`push delivered count=${results.length} type=${job.type}`);
  }
}
