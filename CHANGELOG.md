# Changelog

Release version is **`package.json` → `version`** (semver). It appears on every API JSON response, `GET /health`, container startup logs, and OpenAPI `info.version`.

Bump rules for agents and deploys: [`.cursor/rules/00-backend-core.mdc`](.cursor/rules/00-backend-core.mdc) and [`deploy/README.md`](deploy/README.md#api-release-version-packagejson).

## [0.9.0] — 2026-12-30

### Added

- Society onboarding: bootstrap, public discovery, flat activation invites, family join, self-registration queue, CSV roster imports, guard provision QR, and readiness dashboard.

## [0.8.0] — 2026-12-30

### Added

- Phone or email login identity, dual-mode native refresh tokens, push device registry, zero-PII `pg-boss` notification queue, gate SSE stream, and a 520-flat production Compose override.

## [0.7.0] — 2026-12-28


### Added

- `GET /api/v1/handover/eligible-users` — Chairman-only picker of active non-guard users (`id`, `displayName`, `role`, `flatLabel`). Phone, email, password hash, identifier, and KYC fields are excluded from the query and the response.

## [0.6.0] — 2026-12-28

Phase 1 Feature 5B (Module C completion): digital handover vault, committee transfer, vendor AMC tracker, and transparent maintenance ledger.

### Added

- Governance documents in private `governance-docs` with PUBLIC vs COMMITTEE_ONLY visibility and authenticated streaming (no storage keys in JSON).
- Chairman-only committee office transfer with refresh-token revocation.
- MC-only vendor directory, AMC contracts, expiry alerts, and service logs.
- Maintenance bills in integer paise, treasurer-only defaulter list, NOCs blocked by `PENDING_DUES_EXIST`, and resident-visible society expenses/receipts in `ledger-receipts`.
- Migration `20261228010000_phase1_handover_vendors_ledger` with paise and date-window CHECK constraints.

## [0.5.0] — 2026-12-27

Phase 1 Feature 5A (Module B completion): flat directory, tenant KYC vault, lease-expiry alerts, compiled Docker seed.

### Added

- Directory APIs for members, pets, and emergency contacts with fail-closed role mapping.
- Tenant leases, private `kyc-vault` uploads (magic-byte PDF/JPEG/PNG/WebP, 5MB), authenticated file streaming, and Secretary/Chairman expiry alerts.
- Migration `20261227120000_phase1_directory_kyc` with `lease_end_date > lease_start_date`.
- Docker builder compiles `prisma/seed.ts` to `dist/prisma/seed.js` so production seed needs no `tsx`.

## [0.4.0] — 2026-12-27

Phase 1 Feature 4 (Module B): helpdesk / complaint tracker and amenity booking.

### Added

- Helpdesk tickets with a fail-closed state machine, private `helpdesk-photos` bucket, and authenticated photo streaming (no storage keys in JSON).
- Amenities and bookings with a PostgreSQL `EXCLUDE USING gist` overlap lock; `23P01` maps to `409 BOOKING_SLOT_CONFLICT`.
- Resident calendar privacy wall: other flats expose occupancy only.
- Migration `20261227010000_phase1_helpdesk_amenities`; seed amenities, one B-304 ticket, one A-101 booking.

## [0.3.0] — 2026-12-26

Phase 1 Feature 3 (Module A completion): MinIO visitor photos, daily help attendance, vehicle sticker directory.

### Added

- Private object storage: `MinioObjectStorage` (env `MINIO_*`) and `InMemoryObjectStorage` (`STORAGE_DRIVER=memory`). No public/presigned URLs; uploads verified by magic bytes (JPEG/PNG/WebP, 2MB), server-generated keys.
- `POST /api/v1/gate/photos` (Guard), `GET /api/v1/gate/entries/:id/photo` (flat-scoped, `nosniff`, private cache). Gate entries expose `hasPhoto` only.
- Daily help: `/api/v1/daily-help` (create, list, flat link/unlink, `check-in-out`, `my-flat/logs`). Guards never see phone/PIN/QR.
- Vehicles: `/api/v1/vehicles` (create, patch, delete, `search`, `my-flat`). Guard projection is plate/type/model/sticker/wing/flat only.
- Migration `20261226140000_phase1_daily_help_vehicles`; seed data for B-304 staff and two vehicles.

### Fixed

- `BaseRoleMapper` now fails closed (403) on unknown roles.
- Prisma FK violation (`P2003`) maps to `400 INVALID_FLAT` / `INVALID_REFERENCE` instead of 500.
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