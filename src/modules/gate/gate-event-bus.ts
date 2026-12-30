import { Injectable } from '@nestjs/common';
import { EventEmitter } from 'node:events';
import type { GateEntryDomain } from './gate.types.js';

export type GateBusEventName = 'entry.created' | 'entry.decided';

@Injectable()
export class GateEventBus {
  private readonly emitter = new EventEmitter();

  emitCreated(entry: GateEntryDomain): void {
    this.emitter.emit('entry.created', entry);
  }

  emitDecided(entry: GateEntryDomain): void {
    this.emitter.emit('entry.decided', entry);
  }

  subscribe(
    event: GateBusEventName,
    listener: (entry: GateEntryDomain) => void,
  ): () => void {
    this.emitter.on(event, listener);
    return () => {
      this.emitter.off(event, listener);
    };
  }
}
