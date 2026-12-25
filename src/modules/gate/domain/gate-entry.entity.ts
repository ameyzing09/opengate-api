import { GateEntryStatus } from '../../../common/enums/gate-entry-status.enum.js';
import { GateEntryType } from '../../../common/enums/gate-entry-type.enum.js';
import { DomainTransitionException } from './domain-transition.exception.js';

export type GateEntryEntityProps = {
  id: string;
  status: GateEntryStatus;
  entryType: GateEntryType;
};

export class GateEntryEntity {
  private constructor(private readonly props: GateEntryEntityProps) {}

  static fromProps(props: GateEntryEntityProps): GateEntryEntity {
    return new GateEntryEntity({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get status(): GateEntryStatus {
    return this.props.status;
  }

  get entryType(): GateEntryType {
    return this.props.entryType;
  }

  approve(): GateEntryStatus {
    return this.transition(GateEntryStatus.APPROVED);
  }

  deny(): GateEntryStatus {
    return this.transition(GateEntryStatus.DENIED);
  }

  leaveAtGate(): GateEntryStatus {
    if (this.props.entryType !== GateEntryType.DELIVERY) {
      throw new DomainTransitionException(
        'LEAVE_AT_GATE only allowed for DELIVERY entries',
        this.props.status,
        GateEntryStatus.LEAVE_AT_GATE,
      );
    }
    return this.transition(GateEntryStatus.LEAVE_AT_GATE);
  }

  expire(): GateEntryStatus {
    return this.transition(GateEntryStatus.EXPIRED);
  }

  private transition(target: GateEntryStatus): GateEntryStatus {
    if (this.props.status !== GateEntryStatus.PENDING) {
      throw new DomainTransitionException(
        `Cannot transition from ${this.props.status} to ${target}`,
        this.props.status,
        target,
      );
    }
    const allowed = this.allowedTargets();
    if (!allowed.includes(target)) {
      throw new DomainTransitionException(
        `Illegal transition from ${this.props.status} to ${target}`,
        this.props.status,
        target,
      );
    }
    this.props.status = target;
    return target;
  }

  private allowedTargets(): GateEntryStatus[] {
    const base = [
      GateEntryStatus.APPROVED,
      GateEntryStatus.DENIED,
      GateEntryStatus.EXPIRED,
    ];
    if (this.props.entryType === GateEntryType.DELIVERY) {
      return [...base, GateEntryStatus.LEAVE_AT_GATE];
    }
    return base;
  }
}
