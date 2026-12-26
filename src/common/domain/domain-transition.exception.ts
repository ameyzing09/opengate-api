export class DomainTransitionException extends Error {
  constructor(
    message: string,
    readonly fromStatus: string,
    readonly toStatus: string,
  ) {
    super(message);
    this.name = 'DomainTransitionException';
  }
}
