# OpenGate API

Backend for society gate and operations. Built with **NestJS**, the **Fastify** adapter, **PostgreSQL** (Prisma), and strict layered boundaries (Controller → Service → Repository → RoleMapper).

This bootstrap includes health checks, security guardrails, and audit foundations—not full CRUD modules yet.

**What shipped in each API version:** see **[`CHANGELOG.md`](CHANGELOG.md)** (`version` in `package.json` is what clients and `/health` report).

---

## Prerequisites

Install these before your first run:

| Tool | Notes |
|------|--------|
| **Node.js** | LTS or current (20+ recommended). This repo uses ESM (`"type": "module"`). |
| **pnpm** | **Required** for scripts and installs. If `pnpm` fails via Corepack, install globally: `npm install -g pnpm@9` |
| **PostgreSQL** | Local instance or Docker. You need a database you can connect to with a `DATABASE_URL`. |

Optional: [Docker Desktop](https://www.docker.com/products/docker-desktop/) for running Postgres without a system install.

### Full stack with Docker (recommended for operators)

To run **API + UI + Postgres + MinIO** together (no local Node install required), use the compose stack in this repo plus a sibling **[opengate-ui](https://github.com/ameyzing09/opengate-ui)** checkout.

**Quick start:** see **[`deploy/README.md`](deploy/README.md)** — first-time setup, updates, backups, Cloudflare Tunnel, and troubleshooting.

```bash
cd deploy && cp .env.example .env && docker compose up -d --build
```

Then open `http://localhost:8080` (or `APP_PORT` from `.env`).

---

## First-time setup (local)

### 1. Clone and install dependencies

```bash
git clone <your-repo-url> opengate-api
cd opengate-api
pnpm install
```

### 2. Environment variables

Copy the example file and edit it with your real Postgres credentials:

```bash
cp .env.example .env
```

| Variable | Purpose |
|----------|---------|
| `PORT` | HTTP port (default `3000`) |
| `NODE_ENV` | e.g. `development` |
| `DATABASE_URL` | Prisma connection string, e.g. `postgresql://postgres:postgres@localhost:5432/opengate?schema=public` |
| `AI_WORKER_ENABLED` | `false` by default; health reports `aiWorker: "disabled"` until Phase 2 |

Never commit `.env` or secrets. Only `.env.example` belongs in git.

### 3. Create the database

Create an empty database matching your `DATABASE_URL` (name is often `opengate`):

**psql example:**

```bash
psql -U postgres -c "CREATE DATABASE opengate;"
```

**Docker Postgres example:**

```bash
docker run --name opengate-postgres -e POSTGRES_PASSWORD=postgres -e POSTGRES_DB=opengate -p 5432:5432 -d postgres:16
```

Then set in `.env`:

```env
DATABASE_URL=postgresql://postgres:postgres@localhost:5432/opengate?schema=public
```

### 4. Run migrations and generate Prisma Client

```bash
pnpm exec prisma migrate dev
pnpm exec prisma generate
```

This applies:

- Initial schema (`User`, `Flat`, `AuditLog`)
- **Audit log immutability** trigger (updates/deletes on `audit_logs` are rejected)

For a fresh DB in CI or production-style deploys, use:

```bash
pnpm exec prisma migrate deploy
```

### 5. Start the API

```bash
pnpm start:dev
```

The app listens on `http://localhost:3000` (or your `PORT`).

---

## Verify it works

**Health (Postgres + AI worker status):**

```bash
curl http://localhost:3000/health
```

Example response when the database is up and AI worker is off:

```json
{
  "status": "ok",
  "postgres": "up",
  "aiWorker": "disabled"
}
```

**Interactive API docs (Swagger UI):**

Open [http://localhost:3000/docs](http://localhost:3000/docs) in a browser.

**Export OpenAPI JSON** (no running server required; uses a build + stub DB connect):

```bash
pnpm export:openapi
```

Writes `openapi.json` in the project root (gitignored). Nothing to commit—see **OpenGate UI (sibling repo)** below.

---

## OpenGate UI (sibling repo)

Keep **`opengate-api`** and **`opengate-ui`** as sibling folders (e.g. `Projects/opengate-api` and `Projects/opengate-ui`). The UI does **not** use a committed `openapi.yaml`; it regenerates types from this app on demand.

**Before you change endpoints or run UI codegen:**

1. **`git pull` in both repos** (use matching feature branches when working a cross-repo change).
2. Install deps if needed: `pnpm install` in each repo.
3. From **`opengate-ui`**: `pnpm gen:api` — runs `export:openapi` here, then updates `src/generated/api-types.ts`.
4. When API routes/DTOs change, commit API work and include the regenerated `api-types.ts` in the UI PR.

---

## Scripts reference

| Command | What it does |
|---------|----------------|
| `pnpm install` | Install dependencies |
| `pnpm start:dev` | Dev server with watch |
| `pnpm start` | Start without watch |
| `pnpm build` | Compile to `dist/` |
| `pnpm start:prod` | Run compiled `dist/main.js` (run `pnpm build` first) |
| `pnpm test` | Unit tests (Vitest) |
| `pnpm test:e2e` | E2E tests (Vitest + Supertest) |
| `pnpm test:cov` | Coverage report |
| `pnpm typecheck` | TypeScript `strict` check |
| `pnpm lint` | ESLint |
| `pnpm lint:ox` | Optional oxlint pass |
| `pnpm format` | Prettier on `src/` and `test/` |
| `pnpm export:openapi` | Generate `openapi.json` |

Before finishing feature work, run:

```bash
pnpm typecheck && pnpm lint && pnpm test
```

---

## Project layout (high level)

```
src/
├── common/           # Enums, value objects, interfaces, RBAC, filters
├── infrastructure/   # Prisma, audit logger, AI worker stub
├── modules/health/   # GET /health
├── dev/              # OpenAPI export (build artifact)
└── main.ts           # Fastify bootstrap, validation, Swagger, pino
prisma/
├── schema.prisma
└── migrations/       # Includes audit_logs immutability trigger
.cursor/rules/        # AI/coding guardrails for this repo
```

**Rules of thumb:**

- Controllers must **not** import Prisma or repositories directly.
- Responses that carry resident data should go through **`BaseRoleMapper`** subclasses (privacy wall).
- KYC / roles / finance operations must use **`IAuditLogger`** (`AUDIT_LOGGER` token) when you add those features.

See `.cursor/rules/*.mdc` for enforced conventions.

---

## Troubleshooting

**`pnpm` / Corepack errors (e.g. missing `pnpm.cjs`)**

```bash
npm install -g pnpm@9
pnpm --version
```

**Prisma: `Can't reach database`**

- Confirm Postgres is running and `DATABASE_URL` host/port/user/password/database match.
- Test: `pnpm exec prisma db pull` (or connect with `psql`).

**Health shows `postgres: "down"`**

- API is running but DB is unreachable or migrations were not applied. Run `pnpm exec prisma migrate dev` and restart.

**Port already in use**

- Change `PORT` in `.env` or stop the process using port 3000.

**OpenAPI export fails on a clean machine**

- Run `pnpm build` first. Export sets `SKIP_DB_CONNECT=true` so it does not need a live DB.

---

## Production notes (brief)

**Docker (Phase 1):** use **[`deploy/README.md`](deploy/README.md)** — production checklist, secret rotation, backups, and upgrade flow.

**Bare Node host (alternative):**

1. Set `NODE_ENV=production` and strong `DATABASE_URL` credentials.
2. `pnpm build && pnpm start:prod`
3. Apply migrations with `pnpm exec prisma migrate deploy` against the production database.
4. Keep `AI_WORKER_ENABLED=false` until the AI worker integration is implemented.

No third-party telemetry is wired into this bootstrap; logging uses **pino** with PII redaction paths configured in `src/common/logging/pino-redact.config.ts`.

---

## License

UNLICENSED (private project—see `package.json`).