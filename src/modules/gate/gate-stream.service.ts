import { Injectable } from '@nestjs/common';
import type { AuthenticatedUser } from '../../common/security/rbac.guard.js';
import { GateEventBus, type GateBusEventName } from './gate-event-bus.js';
import { GateStreamProjector } from './gate-stream.projector.js';
import type { GateEntryDomain, GateEntryDto } from './gate.types.js';

@Injectable()
export class GateStreamService {
  private readonly projector = new GateStreamProjector();

  constructor(private readonly eventBus: GateEventBus) {}

  project(
    user: AuthenticatedUser,
    entry: GateEntryDomain,
  ): GateEntryDto | null {
    return this.projector.project(user, entry);
  }

  subscribe(
    event: GateBusEventName,
    listener: (entry: GateEntryDomain) => void,
  ): () => void {
    return this.eventBus.subscribe(event, listener);
  }
}
