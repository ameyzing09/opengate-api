import { HelpdeskStatus } from '../../../common/enums/helpdesk.enum.js';
import { DomainTransitionException } from '../../../common/domain/domain-transition.exception.js';

const ALLOWED: Readonly<Record<HelpdeskStatus, readonly HelpdeskStatus[]>> = {
  [HelpdeskStatus.OPEN]: [
    HelpdeskStatus.IN_PROGRESS,
    HelpdeskStatus.ESCALATED,
    HelpdeskStatus.CANCELLED,
  ],
  [HelpdeskStatus.IN_PROGRESS]: [
    HelpdeskStatus.RESOLVED,
    HelpdeskStatus.ESCALATED,
  ],
  [HelpdeskStatus.ESCALATED]: [
    HelpdeskStatus.IN_PROGRESS,
    HelpdeskStatus.RESOLVED,
  ],
  [HelpdeskStatus.RESOLVED]: [HelpdeskStatus.CLOSED, HelpdeskStatus.OPEN],
  [HelpdeskStatus.CLOSED]: [],
  [HelpdeskStatus.CANCELLED]: [],
};

export type HelpdeskTicketEntityProps = {
  id: string;
  status: HelpdeskStatus;
  flatId: string;
  rating: number | null;
};

export class HelpdeskTicketEntity {
  private constructor(private readonly props: HelpdeskTicketEntityProps) {}

  static fromProps(props: HelpdeskTicketEntityProps): HelpdeskTicketEntity {
    return new HelpdeskTicketEntity({ ...props });
  }

  get id(): string {
    return this.props.id;
  }

  get status(): HelpdeskStatus {
    return this.props.status;
  }

  get flatId(): string {
    return this.props.flatId;
  }

  startProgress(): HelpdeskStatus {
    return this.transition(HelpdeskStatus.IN_PROGRESS);
  }

  escalate(): HelpdeskStatus {
    return this.transition(HelpdeskStatus.ESCALATED);
  }

  resolve(): HelpdeskStatus {
    return this.transition(HelpdeskStatus.RESOLVED);
  }

  cancel(): HelpdeskStatus {
    return this.transition(HelpdeskStatus.CANCELLED);
  }

  closeWithRating(rating: number): HelpdeskStatus {
    if (this.props.rating !== null || this.props.status === HelpdeskStatus.CLOSED) {
      throw new DomainTransitionException(
        'Ticket has already been rated',
        this.props.status,
        HelpdeskStatus.CLOSED,
      );
    }
    if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
      throw new DomainTransitionException(
        'Rating must be an integer from 1 to 5',
        this.props.status,
        HelpdeskStatus.CLOSED,
      );
    }
    const next = this.transition(HelpdeskStatus.CLOSED);
    this.props.rating = rating;
    return next;
  }

  reopen(): HelpdeskStatus {
    return this.transition(HelpdeskStatus.OPEN);
  }

  private transition(target: HelpdeskStatus): HelpdeskStatus {
    const allowed = ALLOWED[this.props.status];
    if (!allowed.includes(target)) {
      throw new DomainTransitionException(
        `Cannot transition from ${this.props.status} to ${target}`,
        this.props.status,
        target,
      );
    }
    this.props.status = target;
    return target;
  }
}
