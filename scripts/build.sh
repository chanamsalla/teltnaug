#!/usr/bin/env bash
# build.sh — P2 packaging: the one documented command that produces a deployable artifact.
#
# The game is a single HTML file with zero runtime dependencies; "build" therefore means:
#   1. syntax-gate the shipped JS (same node --check deploy.sh runs),
#   2. bundle the static artifact tree into dist/ (page + PWA shell + all art),
#   3. write SHA256SUMS so a deploy can be verified byte-for-byte.
#
# Usage:  bash scripts/build.sh          # -> dist/
#         npm run build                  # same
# Full test gate remains: npm test (headless probes) + npm run test:e2e (Playwright).
set -euo pipefail
cd "$(dirname "$0")/.."

OUT=dist
rm -rf "$OUT"
mkdir -p "$OUT"

echo '== gate: game JS parses =='
sed -n '/^<script>/,/^<\/script>/p' teltnaug.html | sed '1d;$d' > /tmp/teltnaug-build.js
node --check /tmp/teltnaug-build.js
echo 'ok'

echo '== bundle -> dist/ =='
cp teltnaug.html manifest.webmanifest sw.js "$OUT/"
cp -r assets "$OUT/assets"

echo '== checksums =='
( cd "$OUT" && find . -type f | sort | xargs sha256sum > SHA256SUMS )

FILES=$(find "$OUT" -type f ! -name SHA256SUMS | wc -l)
SIZE=$(du -sh "$OUT" | cut -f1)
echo "built dist/ — $FILES files, $SIZE"
echo 'deploy: publish dist/ contents to the static host at the game path (see docs/DEPLOY-RELAY.md for the relay side)'