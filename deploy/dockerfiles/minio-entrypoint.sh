#!/bin/bash
set -euo pipefail
chown -R minio:minio /data
exec runuser -u minio -- /usr/local/bin/minio "$@"