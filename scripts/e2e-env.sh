#!/usr/bin/env bash
# ──────────────────────────────────────────────────────────────────────────────
# E2E Test Environment
#
# Spins up the full system for Playwright E2E tests, then tears it down
# cleanly. Works both in CI (GitHub Actions) and locally.
#
# Usage:
#   bash scripts/e2e-env.sh           # run E2E tests
#   bash scripts/e2e-env.sh --local   # run locally (starts its own PostgreSQL)
#
# Environment:
#   - Backend (Hono) on port 3001 with stub auth, mock LLM, test DB
#   - Frontend static site (Next.js export) served on port 3000
#   - Portal SPA served by the backend on port 3001 (/portal/*)
#   - Playwright tests run against both
#
# The script is idempotent — re-running it after a failure is safe.
# ──────────────────────────────────────────────────────────────────────────────
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
ROOT_DIR="$(cd "$SCRIPT_DIR/.." && pwd)"

# PIDs we need to clean up
BACKEND_PID=""
FRONTEND_SERVER_PID=""
LOCAL_PG_CONTAINER=""

# ─── Cleanup ─────────────────────────────────────────────────────────────────
cleanup() {
  echo ""
  echo "▸ Tearing down E2E environment..."

  if [[ -n "$BACKEND_PID" ]] && kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo "  Stopping backend (PID $BACKEND_PID)..."
    kill "$BACKEND_PID" 2>/dev/null || true
    wait "$BACKEND_PID" 2>/dev/null || true
  fi

  if [[ -n "$FRONTEND_SERVER_PID" ]] && kill -0 "$FRONTEND_SERVER_PID" 2>/dev/null; then
    echo "  Stopping frontend server (PID $FRONTEND_SERVER_PID)..."
    kill "$FRONTEND_SERVER_PID" 2>/dev/null || true
    wait "$FRONTEND_SERVER_PID" 2>/dev/null || true
  fi

  if [[ -n "$LOCAL_PG_CONTAINER" ]]; then
    echo "  Stopping local PostgreSQL container ($LOCAL_PG_CONTAINER)..."
    docker rm -f "$LOCAL_PG_CONTAINER" 2>/dev/null || true
  fi

  echo "  Cleanup complete."
}
trap cleanup EXIT

# ─── Parse arguments ─────────────────────────────────────────────────────────
LOCAL_MODE=false
for arg in "$@"; do
  case $arg in
    --local) LOCAL_MODE=true ;;
  esac
done

cd "$ROOT_DIR"

# ─── Database environment ────────────────────────────────────────────────────
# Default to test database config; CI provides these via service containers.
export VAALITENTTI_DB_HOST="${VAALITENTTI_DB_HOST:-localhost}"
export VAALITENTTI_DB_PORT="${VAALITENTTI_DB_PORT:-5432}"
export VAALITENTTI_DB_NAME="${VAALITENTTI_DB_NAME:-vaalitentti_test}"
export VAALITENTTI_DB_USER="${VAALITENTTI_DB_USER:-postgres}"
export VAALITENTTI_DB_PASSWORD="${VAALITENTTI_DB_PASSWORD:-postgres}"
export VAALITENTTI_TEST_DB_HOST="${VAALITENTTI_TEST_DB_HOST:-localhost}"
export VAALITENTTI_TEST_DB_PORT="${VAALITENTTI_TEST_DB_PORT:-5432}"
export VAALITENTTI_TEST_DB_NAME="${VAALITENTTI_TEST_DB_NAME:-vaalitentti_test}"
export VAALITENTTI_TEST_DB_USER="${VAALITENTTI_TEST_DB_USER:-postgres}"
export VAALITENTTI_TEST_DB_PASSWORD="${VAALITENTTI_TEST_DB_PASSWORD:-postgres}"

# Backend runs with no AI API keys → falls back to placeholder responses (mock LLM)
# Stub auth is the default when no other auth provider is configured
export PORT="${PORT:-3001}"
export SKIP_TRANSCRIPT_FETCH="${SKIP_TRANSCRIPT_FETCH:-true}"

# Build secret for transcript export endpoint (used by cross-system E2E test)
export BUILD_SECRET="${BUILD_SECRET:-e2e-test-secret}"

# ─── Local PostgreSQL (only in --local mode) ─────────────────────────────────
if [[ "$LOCAL_MODE" == "true" ]]; then
  echo "▸ Starting local PostgreSQL container for E2E tests..."
  LOCAL_PG_CONTAINER="vaalitentti-e2e-pg-$$"
  docker run -d \
    --name "$LOCAL_PG_CONTAINER" \
    -e POSTGRES_USER=postgres \
    -e POSTGRES_PASSWORD=postgres \
    -e POSTGRES_DB=vaalitentti_test \
    -p "${VAALITENTTI_DB_PORT}:5432" \
    postgres:16 >/dev/null

  echo "  Waiting for PostgreSQL to be ready..."
  for i in $(seq 1 30); do
    if docker exec "$LOCAL_PG_CONTAINER" pg_isready -U postgres -q 2>/dev/null; then
      echo "  PostgreSQL is ready."
      break
    fi
    if [[ $i -eq 30 ]]; then
      echo "  ERROR: PostgreSQL did not become ready in time." >&2
      exit 1
    fi
    sleep 1
  done
fi

# ─── Build all packages ─────────────────────────────────────────────────────
echo ""
echo "▸ Building all packages..."
npx turbo run build

# ─── Database setup ──────────────────────────────────────────────────────────
echo ""
echo "▸ Running database migrations..."
cd "$ROOT_DIR/packages/backend"
npx tsx src/db/migrate.ts
echo ""
echo "▸ Seeding database with test data..."
npx tsx src/db/seed.ts
echo ""
echo "▸ Cleaning up stale session data from previous runs..."
PGPASSWORD="$VAALITENTTI_DB_PASSWORD" node -e "
const { Client } = require('pg');
const c = new Client({
  host: process.env.VAALITENTTI_DB_HOST,
  port: process.env.VAALITENTTI_DB_PORT,
  user: process.env.VAALITENTTI_DB_USER,
  password: process.env.VAALITENTTI_DB_PASSWORD,
  database: process.env.VAALITENTTI_DB_NAME,
});
c.connect()
  .then(() => c.query('TRUNCATE chat_messages, tentti_sessions CASCADE'))
  .then(() => { console.log('  Session data cleaned.'); return c.end(); })
  .catch((e) => { console.log('  Warning: Could not clean sessions:', e.message); c.end(); });
"
cd "$ROOT_DIR"

# ─── Start backend ──────────────────────────────────────────────────────────
echo ""
echo "▸ Starting backend server on port $PORT..."
cd "$ROOT_DIR/packages/backend"
node dist/index.js &
BACKEND_PID=$!
cd "$ROOT_DIR"

# Wait for backend to be ready
echo "  Waiting for backend health check..."
for i in $(seq 1 30); do
  if curl -sf "http://localhost:${PORT}/health" >/dev/null 2>&1; then
    echo "  Backend is ready (PID $BACKEND_PID)."
    break
  fi
  if ! kill -0 "$BACKEND_PID" 2>/dev/null; then
    echo "  ERROR: Backend process died." >&2
    exit 1
  fi
  if [[ $i -eq 30 ]]; then
    echo "  ERROR: Backend did not become ready in time." >&2
    exit 1
  fi
  sleep 1
done

# ─── Serve frontend static site ─────────────────────────────────────────────
echo ""
echo "▸ Serving frontend static site on port 3000..."
npx serve packages/frontend/out -l 3000 --no-clipboard &
FRONTEND_SERVER_PID=$!

# Wait for the frontend to be ready
echo "  Waiting for frontend server..."
for i in $(seq 1 15); do
  if curl -sf "http://localhost:3000" >/dev/null 2>&1; then
    echo "  Frontend is ready (PID $FRONTEND_SERVER_PID)."
    break
  fi
  if ! kill -0 "$FRONTEND_SERVER_PID" 2>/dev/null; then
    echo "  ERROR: Frontend server process died." >&2
    exit 1
  fi
  if [[ $i -eq 15 ]]; then
    echo "  ERROR: Frontend server did not become ready in time." >&2
    exit 1
  fi
  sleep 1
done

# ─── Run Playwright E2E tests ───────────────────────────────────────────────
echo ""
echo "▸ Running Playwright E2E tests..."
npx playwright test
E2E_EXIT=$?

echo ""
if [[ $E2E_EXIT -eq 0 ]]; then
  echo "✓ E2E tests passed."
else
  echo "✗ E2E tests failed (exit code $E2E_EXIT)."
fi

exit $E2E_EXIT
