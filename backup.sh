#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
node scripts/backup.mjs
if [ "${1:-}" = "--with-audio" ]; then
 tar -czf "data/backups/audio-$(date +%Y%m%d-%H%M%S).tar.gz" -C data audio
fi
