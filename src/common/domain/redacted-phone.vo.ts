const MASK_PREFIX_LEN = 2;
const MASK_SUFFIX_LEN = 2;

export class RedactedPhone {
  private constructor(private readonly digits: string) {}

  static from(raw: string): RedactedPhone {
    const digits = raw.replace(/\D/g, '');
    if (digits.length < 8) {
      throw new Error('Phone number must contain at least 8 digits');
    }
    return new RedactedPhone(digits);
  }

  /** Returns full digits only when caller is explicitly authorized to see PII. */
  reveal(authorized: boolean): string {
    if (!authorized) {
      return this.masked();
    }
    return this.digits;
  }

  masked(): string {
    if (this.digits.length <= MASK_PREFIX_LEN + MASK_SUFFIX_LEN) {
      return '*'.repeat(this.digits.length);
    }
    const middle =
      this.digits.length - MASK_PREFIX_LEN - MASK_SUFFIX_LEN;
    return (
      this.digits.slice(0, MASK_PREFIX_LEN) +
      '*'.repeat(middle) +
      this.digits.slice(-MASK_SUFFIX_LEN)
    );
  }

  toJSON(authorized = false): string {
    return this.reveal(authorized);
  }
}