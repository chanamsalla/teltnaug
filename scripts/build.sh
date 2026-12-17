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

echo '== gate: index.html mirrors teltnaug.html =='
# SF-3 invariant: the live host serves the game at the directory URL via index.html, and sw.js
# precaches it as the offline navigation fallback — it must be a byte copy of teltnaug.html.
if ! cmp -s index.html teltnaug.html; then
  echo 'FAIL index.html has drifted from teltnaug.html — re-copy it: cp teltnaug.html index.html'
  exit 1
fi
echo 'ok'

echo '== bundle -> dist/ =='
cp teltnaug.html manifest.webmanifest sw.js index.html "$OUT/"
cp -r assets "$OUT/assets"

echo '== checksums =='
# SF-4: exclude SHA256SUMS itself from the enumeration (the old redirect created it before find
# ran, so it hashed its own empty-file entry and `sha256sum -c` always reported FAILED). The
# glob also excludes the SHA256SUMS.tmp staging file — the redirect creates it before find runs,
# so it has the same self-hash race one name over.
( cd "$OUT" && find . -type f ! -name 'SHA256SUMS*' | sort | xargs sha256sum > SHA256SUMS.tmp && mv SHA256SUMS.tmp SHA256SUMS )

FILES=$(find "$OUT" -type f ! -name SHA256SUMS | wc -l)
SIZE=$(du -sh "$OUT" | cut -f1)
echo "built dist/ — $FILES files, $SIZE"
echo 'deploy: publish dist/ contents to the static host at the game path (see docs/DEPLOY-RELAY.md for the relay side)'