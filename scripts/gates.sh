#!/usr/bin/env bash
# Roda tipos, lint, documentos e testes em um projeto Compose descartável, separado do produto.
set -euo pipefail
cd "$(dirname "$0")/.."

compose() {
  docker compose -p "${COMPOSE_PROJECT_NAME:-catraca}-gates" -f docker-compose.gates.yml "$@"
}
limpar() {
  compose down --volumes --remove-orphans --timeout 0 >/dev/null 2>&1 || true
}
trap limpar EXIT
trap 'exit 130' INT
trap 'exit 143' TERM

compose build --quiet gates
compose run --rm -T gates
