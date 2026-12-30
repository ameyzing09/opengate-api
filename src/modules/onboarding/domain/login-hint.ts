export function maskLoginHint(
  phone: string | null,
  email: string | null,
): string {
  if (phone) {
    const digits = phone.replace(/\D/g, '');
    if (digits.length < 4) {
      return '****';
    }
    return `${'*'.repeat(Math.max(0, digits.length - 4))}${digits.slice(-4)}`;
  }
  if (email) {
    const [local, domain] = email.split('@');
    const head = (local ?? '').slice(0, 1);
    return `${head}***@${domain ?? '***'}`;
  }
  return '****';
}
