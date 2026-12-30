import { Module } from '@nestjs/common';
import { NOTIFICATION_DISPATCHER } from '../../common/interfaces/notification.interface.js';
import { PUSH_TRANSPORT } from '../../common/interfaces/push-transport.interface.js';
import { AuthModule } from '../auth/auth.module.js';
import { GatePushNotifier } from './gate-push.notifier.js';
import { NoOpNotificationDispatcher } from './noop-notification.dispatcher.js';
import { NotificationsController } from './notifications.controller.js';
import { NotificationsRepository } from './notifications.repository.js';
import { NotificationsService } from './notifications.service.js';
import { PgBossNotificationDispatcher } from './pg-boss-notification.dispatcher.js';
import { StubPushTransport } from './stub-push.transport.js';
import { RbacGuard } from '../../common/security/rbac.guard.js';

@Module({
  imports: [AuthModule],
  controllers: [NotificationsController],
  providers: [
    NotificationsService,
    NotificationsRepository,
    GatePushNotifier,
    NoOpNotificationDispatcher,
    PgBossNotificationDispatcher,
    StubPushTransport,
    RbacGuard,
    { provide: PUSH_TRANSPORT, useExisting: StubPushTransport },
    {
      provide: NOTIFICATION_DISPATCHER,
      useFactory: (
        noop: NoOpNotificationDispatcher,
        boss: PgBossNotificationDispatcher,
      ) => (process.env.PUSH_ENABLED === 'true' ? boss : noop),
      inject: [NoOpNotificationDispatcher, PgBossNotificationDispatcher],
    },
  ],
  exports: [NOTIFICATION_DISPATCHER, GatePushNotifier, NotificationsRepository],
})
export class NotificationsModule {}
