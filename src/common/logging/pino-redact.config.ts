export const PINO_REDACT_PATHS = [
  '*.phone',
  '*.mobile',
  '*.kycPath',
  '*.password',
  '*.authorization',
  '*.token',
  '*.refreshToken',
  '*.pushToken',
  '*.identifier',
  'req.headers.authorization',
  'req.headers.cookie',
] as const;