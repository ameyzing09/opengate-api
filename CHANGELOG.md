# Changelog

Release version is **`package.json` → `version`** (semver). It appears on every API JSON response, `GET /health`, container startup logs, and OpenAPI `info.version`.

Bump rules for agents and deploys: [`.cursor/rules/00-backend-core.mdc`](.cursor/rules/00-backend-core.mdc) and [`deploy/README.md`](deploy/README.md#api-release-version-packagejson).

## [0.2.0] — 2026-12-26

Phase 1 Feature 2: resident guest passes, notice board, polls, Chairman audit viewer.

### Added

- `POST|GET /api/v1/gate/passes`, `DELETE /api/v1/gate/passes/:id` (Resident) — 6-digit CSPRNG OTP, max 72h window, QR payload `OPENGATE:PASS:<flatId>:<otp>`, flat-scoped, `GUEST_PASS_CREATED` / `GUEST_PASS_REVOKED` audit.
- Notices: `POST|GET /api/v1/notices`, `POST /api/v1/notices/:id/read` (idempotent). EMERGENCY is Chairman-only; read breakdown only for committee roles.
- Polls: `POST|GET /api/v1/polls`, `POST /api/v1/polls/:id/vote`. One flat, one vote enforced by `UNIQUE (poll_id, flat_id)`; duplicate maps to `409`. Votes are never attributed to residents in responses or audit.
- `GET /api/v1/audit-logs` (Chairman only, read-only, paginated max 50, filters `action`, `actorRole`, `from`, `to`, PII-redacted metadata).
- Migration `phase1_community_notices_polls`: `notices`, `notice_read_receipts`, `polls`, `poll_options`, `poll_votes`, `guest_passes.revoked_at`, CHECK constraints and partial unique index on redeemable OTPs.
- Seed: sample notices, community poll, `A-101` resident.

### Changed

- **Privacy wall:** `GateEntryRoleMapper.forGuard()` now builds an explicit field allowlist instead of `delete dto.note`.
- `POST /gate/passes/verify` ignores revoked passes.
## [0.1.0] — 2025-12-25

Phase 1 API release baseline (auth, gate, Docker deploy, privacy/RBAC tests).

### Added

- Global `ApiVersionInterceptor` — every successful JSON response includes `version`.
- Error envelope includes `version`: `{ statusCode, code, message, version, details? }`.
- `GET /health` returns `version` alongside `status`, `postgres`, and `aiWorker`.
- Docker API container logs `opengate-api deploy version=<semver>` from `package.json` at start.
- Compose healthcheck fails if `/health` omits a non-empty `version`.

### Changed

- **Version source:** only `package.json` semver — removed `APP_VERSION` build/env override and git-SHA-as-version deploy docs.
- **Package version** set to `0.1.0` for Phase 1 (was `0.0.1`).
- Agent rules: mandatory semver bumps before deploy (patch `x.y.(z+1)`, minor `x.(y+1).0`, major `(x+1).0.0`).

### Removed

- `APP_VERSION` from `Dockerfile`, `deploy/docker-compose.yml`, and `.env.example`.

### Notes for operators

- Before each API deploy, bump `package.json` `version`, then `docker compose up -d --build opengate-api`.
- UI build stamps (`VITE_BUILD_ID`) live in **opengate-ui** — not part of API `version`.