#!/usr/bin/env bash
# Sobe o produto com a seed e só termina quando ele estiver respondendo.
set -euo pipefail
cd "$(dirname "$0")/.."

if ! docker compose -f docker-compose.yml up -d --build --wait --remove-orphans; then
  docker compose -f docker-compose.yml logs --tail 50 >&2 || true
  echo "Falha ao subir a Catraca." >&2
  exit 1
fi
echo "Catraca no ar: http://localhost:${CATRACA_PORT:-8377}"
