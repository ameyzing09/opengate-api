import { Injectable } from '@nestjs/common';
import type {
  IPushTransport,
  PushMessage,
  PushSendResult,
} from '../../common/interfaces/push-transport.interface.js';

@Injectable()
export class StubPushTransport implements IPushTransport {
  sendBatch(messages: PushMessage[]): Promise<PushSendResult[]> {
    return Promise.resolve(
      messages.map((message) => ({
        token: message.token,
        invalid: message.token.startsWith('invalid:'),
      })),
    );
  }
}
