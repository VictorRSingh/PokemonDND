#!/usr/bin/env sh
set -eu

: "${NEXTAUTH_URL:?Set NEXTAUTH_URL to the exact local origin, for example http://127.0.0.1:3000}"
export PORT="${PORT:-3000}"
exec node --import tsx src/server/realtime.ts
