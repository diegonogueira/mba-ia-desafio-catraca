#!/usr/bin/env bash
# Derruba o produto. O volume do banco é preservado.
set -euo pipefail
cd "$(dirname "$0")/.."

docker compose -f docker-compose.yml down --remove-orphans
