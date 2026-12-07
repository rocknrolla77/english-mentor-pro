#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
export PATH="/opt/homebrew/bin:$PATH"
export NEXT_TELEMETRY_DISABLED=1
[ -d node_modules ] || npm ci
[ -f .next/BUILD_ID ] || npm run build
node scripts/launch.mjs
