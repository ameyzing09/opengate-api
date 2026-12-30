export interface NotificationPayload {
  channel: 'sms' | 'email' | 'push';
  recipient: string;
  templateId: string;
  data: Record<string, string>;
}

export type PushEventType =
  | 'GATE_ALERT'
  | 'GATE_ALERT_RESOLVED'
  | 'EMERGENCY_NOTICE';

export type PushDispatchTarget = {
  type: PushEventType;
  userIds: string[];
  excludeUserId?: string;
  data: Record<string, string>;
};

export interface INotificationDispatcher {
  dispatch(payload: NotificationPayload): Promise<void>;
  enqueuePush(target: PushDispatchTarget): Promise<void>;
}

export const NOTIFICATION_DISPATCHER = Symbol('INotificationDispatcher');
