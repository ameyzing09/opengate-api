export type AuthClientMode = 'web' | 'native';

export function resolveAuthClientMode(
  header: string | string[] | undefined,
): AuthClientMode {
  const raw = Array.isArray(header) ? header[0] : header;
  return raw?.trim().toLowerCase() === 'native' ? 'native' : 'web';
}
