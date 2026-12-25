#!/usr/bin/env bash
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
ENV_FILE="${ROOT}/.env"
BACKUP_DIR="${ROOT}/backups"
STAMP="$(date -u +%Y%m%dT%H%M%SZ)"
mkdir -p "${BACKUP_DIR}"
POSTGRES_USER=opengate
POSTGRES_DB=opengate
if [[ -f "${ENV_FILE}" ]]; then
  # shellcheck disable=SC1090
  set -a && source "${ENV_FILE}" && set +a
fi
OUT="${BACKUP_DIR}/opengate_${STAMP}.sql"
compose=(docker compose -f "${ROOT}/docker-compose.yml")
if [[ -f "${ENV_FILE}" ]]; then
  compose+=(--env-file "${ENV_FILE}")
fi
"${compose[@]}" exec -T postgres pg_dump -U "${POSTGRES_USER}" "${POSTGRES_DB}" >"${OUT}"
echo "Wrote ${OUT}"