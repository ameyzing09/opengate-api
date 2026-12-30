import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  NOTIFICATION_DISPATCHER,
  type INotificationDispatcher,
} from '../../common/interfaces/notification.interface.js';
import { NoticeCategory } from '../../common/enums/notice-category.enum.js';
import { NotificationsRepository } from './notifications.repository.js';
import { societyCode } from './push-payload.serializer.js';

@Injectable()
export class GatePushNotifier {
  private readonly logger = new Logger(GatePushNotifier.name);

  constructor(
    private readonly repository: NotificationsRepository,
    @Inject(NOTIFICATION_DISPATCHER)
    private readonly dispatcher: INotificationDispatcher,
  ) {}

  async notifyPending(
    flatId: string,
    entryId: string,
    category: string,
  ): Promise<void> {
    await this.safeEnqueue(async () => {
      const userIds = await this.repository.listUserIdsByFlat(flatId);
      await this.dispatcher.enqueuePush({
        type: 'GATE_ALERT',
        userIds,
        data: {
          type: 'GATE_ALERT',
          entryId,
          category,
          societyCode: societyCode(),
        },
      });
    });
  }

  async notifyResolved(
    flatId: string,
    entryId: string,
    decidedByUserId: string,
  ): Promise<void> {
    await this.safeEnqueue(async () => {
      const userIds = await this.repository.listUserIdsByFlat(flatId);
      await this.dispatcher.enqueuePush({
        type: 'GATE_ALERT_RESOLVED',
        userIds,
        excludeUserId: decidedByUserId,
        data: {
          type: 'GATE_ALERT_RESOLVED',
          entryId,
          societyCode: societyCode(),
        },
      });
    });
  }

  async notifyEmergency(): Promise<void> {
    await this.safeEnqueue(async () => {
      const userIds = await this.repository.listResidentAndCommitteeUserIds();
      await this.dispatcher.enqueuePush({
        type: 'EMERGENCY_NOTICE',
        userIds,
        data: {
          type: 'EMERGENCY_NOTICE',
          category: NoticeCategory.EMERGENCY,
          societyCode: societyCode(),
        },
      });
    });
  }

  private async safeEnqueue(work: () => Promise<void>): Promise<void> {
    try {
      await work();
    } catch {
      this.logger.warn('push enqueue skipped');
    }
  }
}
