const FLAT_PATTERN = /^([A-Za-z]{1,3})-(\d{1,4}[A-Za-z]?)$/;

export class FlatIdentifier {
  private constructor(
    readonly wing: string,
    readonly flatNumber: string,
  ) {}

  static parse(raw: string): FlatIdentifier {
    const trimmed = raw.trim().toUpperCase();
    const match = FLAT_PATTERN.exec(trimmed.replace(/\s+/g, ''));
    if (!match) {
      throw new Error(
        `Invalid flat identifier "${raw}". Expected format: WING-FLAT (e.g. A-101)`,
      );
    }
    return new FlatIdentifier(match[1], match[2]);
  }

  toString(): string {
    return `${this.wing}-${this.flatNumber}`;
  }
}