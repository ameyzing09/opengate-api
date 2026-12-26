process.env.DATABASE_URL ??=
  'postgresql://postgres:postgres@127.0.0.1:5432/opengate?schema=public';
process.env.SKIP_DB_CONNECT = 'true';
process.env.AI_WORKER_ENABLED ??= 'false';process.env.STORAGE_DRIVER ??= 'memory';
