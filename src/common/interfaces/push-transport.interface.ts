export type PushPlatform = 'ANDROID' | 'IOS';

export type PushMessage = {
  token: string;
  platform: PushPlatform;
  data: Record<string, string>;
};

export type PushSendResult = {
  token: string;
  invalid: boolean;
};

export interface IPushTransport {
  sendBatch(messages: PushMessage[]): Promise<PushSendResult[]>;
}

export const PUSH_TRANSPORT = Symbol('IPushTransport');
