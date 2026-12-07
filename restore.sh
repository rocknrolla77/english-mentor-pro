#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
node scripts/restore.mjs "${1:-}"
