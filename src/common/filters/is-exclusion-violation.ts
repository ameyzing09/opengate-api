const EXCLUSION_MARKERS = [
  '23P01',
  'exclusion_violation',
  'amenity_bookings_no_overlap',
] as const;

function textOf(value: unknown): string {
  if (typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number' || typeof value === 'boolean') {
    return String(value);
  }
  if (value instanceof Error) {
    return `${value.message} ${textOf(value.cause)}`;
  }
  if (typeof value === 'object' && value !== null) {
    const record = value as {
      code?: unknown;
      message?: unknown;
      cause?: unknown;
    };
    return `${textOf(record.code)} ${textOf(record.message)} ${textOf(record.cause)}`;
  }
  return '';
}

/** PostgreSQL exclusion_violation (23P01) from gist overlap locks. */
export function isExclusionViolation(exception: unknown): boolean {
  const text = textOf(exception);
  return EXCLUSION_MARKERS.some((marker) => text.includes(marker));
}
