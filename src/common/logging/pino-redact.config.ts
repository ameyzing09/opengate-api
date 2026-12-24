export const PINO_REDACT_PATHS = [
  '*.phone',
  '*.mobile',
  '*.kycPath',
  '*.password',
  '*.authorization',
  '*.token',
  'req.headers.authorization',
  'req.headers.cookie',
] as const;