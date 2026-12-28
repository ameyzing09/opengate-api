# OpenGate Phase 1 — Docker deployment

Run the full stack (PostgreSQL, MinIO, API, PWA UI) on a single machine with **Docker Compose**. Compose files live in this repo; the UI image builds from the separate **[opengate-ui](https://github.com/ameyzing09/opengate-ui)** repository.

**Hygiene:** See [`.cursor/rules/30-docker-hygiene.mdc`](../.cursor/rules/30-docker-hygiene.mdc) — pinned image tags, no exposed DB/MinIO ports, backups and secrets stay out of git.

---

## Architecture

```mermaid
flowchart LR
  Browser -->|APP_PORT| UI[opengate-ui nginx :8080]
  UI -->|/api/* internal| API[opengate-api :3000]
  API --> PG[(postgres)]
  API --> MINIO[(minio)]
  CF[cloudflared profile tunnel] -.-> UI
```

| Service | Role | Host port |
|---------|------|-----------|
| `opengate-ui` | Static PWA; proxies `/api/*` to the API | **Yes** — `${APP_PORT:-8080}` |
| `opengate-api` | NestJS API; runs `prisma migrate deploy` on start | No (internal) |
| `postgres` | PostgreSQL 16 + pgvector | No (internal) |
| `minio` | Private object storage (`gate-photos`, `kyc-vault`, `helpdesk-photos`, `governance-docs`, `ledger-receipts`); **built from upstream MinIO git tags** (Docker Hub `minio/*` images are gone) | No (internal) |
| `minio-init` | One-shot bucket setup (`mc` built from source); `restart: no` so it exits after success | No |
| `cloudflared` | Optional HTTPS tunnel | No (`--profile tunnel`) |

Data persists in Docker volumes `opengate_pg_data` and `opengate_minio_data`.

---

## Prerequisites

| Requirement | Notes |
|-------------|--------|
| **Docker Desktop** or Docker Engine + Compose v2 | [Install Docker](https://docs.docker.com/get-docker/). Verify: `docker compose version`. On Windows, if `docker` is not on PATH in a script shell, use `%LOCALAPPDATA%\Programs\DockerDesktop\resources\bin` or restart the terminal after install. |
| **Git** | To clone API and UI repos. |
| **Disk** | ~2 GB images + room for DB/object storage. |
| **RAM** | ~2 GB free recommended (compose sets per-service `mem_limit`). |

### Repository layout

Clone **both** repos as siblings (default `UI_REPO_PATH` assumes this):

```text
projects/
  opengate-api/          ← you are here (deploy/docker-compose.yml)
  opengate-ui/           ← must contain Dockerfile + nginx.conf
```

Other layouts are fine: set `UI_REPO_PATH` in `deploy/.env` to an absolute or relative path to `opengate-ui`.

---

## First-time deployment

All commands below are from **`opengate-api/deploy/`** unless noted.

### 1. Configure environment

```bash
cd deploy
cp .env.example .env
```

Edit `.env` before any shared or internet-facing install:

| Variable | Purpose |
|----------|---------|
| `APP_PORT` | Host port for the UI (default `8080`). |
| `UI_REPO_PATH` | Path to `opengate-ui` (default `../../opengate-ui`). |
| `POSTGRES_*` | Internal database credentials. |
| `MINIO_ROOT_*` | Internal object storage credentials. |
| `JWT_SECRET` | **Required for production** — long random string for session/JWT signing. |
| `CLOUDFLARE_TUNNEL_TOKEN` | Only if using the tunnel profile. |

Never commit `deploy/.env`. Only `.env.example` belongs in git.

### 2. Validate compose (optional)

From `opengate-api` root:

```bash
docker compose -f deploy/docker-compose.yml config --quiet
```

Exit code `0` means the file parses and paths resolve.

### 3. Build and start

```bash
cd deploy
docker compose up -d --build
```

First start can take several minutes (image pulls + UI/API builds). The API container applies migrations automatically (`prisma migrate deploy`) before listening on port 3000.

### 4. Confirm health

```bash
docker compose ps
```

All long-running services should be `healthy` (or `running` for `minio-init` after it exits successfully).

- **UI:** `http://localhost:8080/` (or your `APP_PORT`)
- **API health (via UI proxy):** `http://localhost:8080/api/...` once you have routes; direct API health is only on the internal network: `GET http://opengate-api:3000/health` from another container.

Example from the host through compose:

```bash
docker compose exec opengate-api node -e "fetch('http://127.0.0.1:3000/health').then(r=>r.json()).then(console.log)"
```

Expect `postgres: "up"` and `aiWorker: "disabled"` with `AI_WORKER_ENABLED=false`.

### 5. Optional demo data (development only)

Migrations do **not** run seed data. To load test users/flats from `prisma/seed.ts` (password documented in that file):

```bash
docker compose exec opengate-api node dist/prisma/seed.js
```

Only use seed on fresh/dev systems — not production societies with real members.

### 6. Optional remote HTTPS (Cloudflare Tunnel)

1. Create a tunnel in Cloudflare Zero Trust and copy the token.
2. Set `CLOUDFLARE_TUNNEL_TOKEN` in `deploy/.env`.
3. Point the tunnel’s **origin** at `http://opengate-ui:8080` on the Docker network (or the published `localhost:APP_PORT` if your tunnel connector runs on the host).
4. Start with the profile:

```bash
docker compose --profile tunnel up -d
```

No host port forwarding is required if traffic enters only via Cloudflare.

---

## Subsequent deploys (updates & fixes)

Use this flow when you `git pull` API or UI changes, or receive a release tag.

### API release version (`package.json`)

Before building **opengate-api**, bump semver in `../package.json`. That value is logged at container start and returned on every API JSON response (including `GET /health`).

| Deploy kind | Bump rule | Examples |
|-------------|-----------|----------|
| Patch (bugfix, small change) | `0.0.<n>` → `0.0.<n+1>` or any `x.y.z` → `x.y.(z+1)` | `0.1.0` → `0.1.1` |
| Minor (backward-compatible feature) | `0.<n>.0` → `0.<n+1>.0` | `0.1.1` → `0.2.0` |
| Major (breaking change) | `<n>.0.0` → `<n+1>.0.0` | `0.2.0` → `1.0.0` |

Agents must bump **before** `docker compose build` — never use git commit SHAs as `version`. UI versioning is maintained in **opengate-ui** separately.

### Standard update (keep data)

```bash
cd deploy
# 1. Backup first (recommended)
./scripts/backup.sh          # Git Bash / WSL / macOS / Linux

# 2. Pull latest code in both repos
git -C .. pull
git -C "$(grep -E '^UI_REPO_PATH=' .env 2>/dev/null | cut -d= -f2- || echo ../../opengate-ui)" pull

# 2b. Bump opengate-api/package.json version (see table above)

# 3. Rebuild and recreate app containers only
docker compose up -d --build opengate-api opengate-ui
```

Postgres and MinIO volumes are unchanged. New API images run `prisma migrate deploy` on startup when migrations ship with the release.

### Update only API or only UI

```bash
docker compose up -d --build opengate-api
# or
docker compose up -d --build opengate-ui
```

### Pull newer base images (Postgres / MinIO)

When compose image tags change in a release:

```bash
docker compose pull postgres minio minio-init cloudflared
docker compose up -d
```

Review release notes before upgrading database major versions.

### Rollback after a bad app deploy

1. Check out the previous Git tag/commit in `opengate-api` and/or `opengate-ui`.
2. Rebuild: `docker compose up -d --build opengate-api opengate-ui`.
3. If a **migration** was applied and must be reversed, restore from backup or follow a manual downgrade path documented in the release — automatic down-migrations are not run in production.

### Stop / start without deleting data

```bash
docker compose stop
docker compose start
```

### Full teardown (destructive)

```bash
docker compose down          # containers + network; keeps volumes
docker compose down -v       # also deletes opengate_pg_data and opengate_minio_data
```

Use `-v` only when you intentionally wipe the society’s database and object storage.

---

## Operations reference

### Logs

```bash
docker compose logs -f --tail=100 opengate-api
docker compose logs -f --tail=100 opengate-ui
```

Log rotation is configured in compose (`json-file`, 10 MB × 3 files per service).

### Database backup

From `deploy/` (requires bash):

```bash
./scripts/backup.sh
```

Writes `deploy/backups/opengate_<UTC-timestamp>.sql` (gitignored). Run backups before upgrades and on a schedule in production.

### Run one-off API commands

```bash
docker compose exec opengate-api pnpm exec prisma migrate status
```

### Change secrets

1. Edit `deploy/.env`.
2. For `JWT_SECRET`, existing sessions invalidate after API recreate.
3. For Postgres password, you must alter the role inside Postgres or recreate the volume — changing only `.env` without updating the DB will break the API.

---

## Troubleshooting

| Symptom | What to check |
|---------|----------------|
| `opengate-ui` build fails | `UI_REPO_PATH` points at `opengate-ui` with `Dockerfile`. Run `docker compose build opengate-ui` and read the build log. |
| API stuck `starting` / unhealthy | `docker compose logs opengate-api` — migration errors, wrong `DATABASE_URL` components in `.env`, or Postgres not healthy. |
| `postgres: "down"` in health | `docker compose ps postgres`; wait for `healthy`; verify credentials match `POSTGRES_*`. |
| Port already in use | Change `APP_PORT` in `.env`, then `docker compose up -d`. |
| UI loads but API 502 | `docker compose ps opengate-api`; API must be `healthy`. UI proxies to `opengate-api:3000` via `API_UPSTREAM` in the UI image. |
| Windows path issues | Use Git Bash or WSL for `backup.sh`; set `UI_REPO_PATH` to a path Docker Desktop can mount (often forward slashes or `//c/...`). |

---

## Production checklist

- [ ] Strong unique `JWT_SECRET`, `POSTGRES_PASSWORD`, `MINIO_ROOT_PASSWORD`
- [ ] `deploy/.env` not in git; restrict file permissions on the server
- [ ] Regular `scripts/backup.sh` (or equivalent automated `pg_dump`)
- [ ] HTTPS via Cloudflare Tunnel or a reverse proxy in front of `APP_PORT`
- [ ] `AI_WORKER_ENABLED=false` until Phase 2 worker is deployed
- [ ] Monitor disk for Docker volumes and `deploy/backups/`

---

## For maintainers & AI agents

**Canonical path:** Phase 1 full stack = `opengate-api/deploy/docker-compose.yml` + root `Dockerfile` + `opengate-ui/Dockerfile`.

**First-time (agent checklist):**

1. Confirm sibling `opengate-ui` exists or set `UI_REPO_PATH`.
2. `cp deploy/.env.example deploy/.env`; flag weak secrets if not local dev.
3. `docker compose -f deploy/docker-compose.yml config --quiet`
4. `cd deploy && docker compose up -d --build`
5. Verify API health via `docker compose exec opengate-api …` (see §4 above).
6. Do not add a UI Dockerfile under `opengate-api/` — UI builds from `opengate-ui` context only.
7. Obey `30-docker-hygiene.mdc` when editing compose or Dockerfiles.

**Update (agent checklist):**

1. Suggest `deploy/scripts/backup.sh` before destructive or migration-heavy pulls.
2. `docker compose up -d --build opengate-api opengate-ui` after code changes.
3. Run `pnpm typecheck` / `pnpm test` in API repo before merge; container build does not replace CI.

**Local dev without full stack:** see root [`README.md`](../README.md) (Postgres on host, `pnpm start:dev`) — different from this compose path.