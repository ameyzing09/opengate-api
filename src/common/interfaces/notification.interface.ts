export interface NotificationPayload {
  channel: 'sms' | 'email' | 'push';
  recipient: string;
  templateId: string;
  data: Record<string, string>;
}

export interface INotificationDispatcher {
  dispatch(payload: NotificationPayload): Promise<void>;
}

export const NOTIFICATION_DISPATCHER = Symbol('INotificationDispatcher');