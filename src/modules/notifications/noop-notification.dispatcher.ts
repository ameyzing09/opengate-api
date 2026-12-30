import { Injectable } from '@nestjs/common';
import type { INotificationDispatcher } from '../../common/interfaces/notification.interface.js';

@Injectable()
export class NoOpNotificationDispatcher implements INotificationDispatcher {
  dispatch(): Promise<void> {
    return Promise.resolve();
  }

  enqueuePush(): Promise<void> {
    return Promise.resolve();
  }
}
