#!/usr/bin/env bash
# One-command deploy (P1-3): local gates first, then the relay container redeploy
# documented in docs/DEPLOY-RELAY.md. Refuses to deploy on any gate failure.
#
# Usage:   scripts/deploy.sh            # gates + relay redeploy + public smoke
#          scripts/deploy.sh gates      # run the gates only, touch nothing remote
#
# Env overrides (defaults match docs/DEPLOY-RELAY.md):
#   TELTNAUG_SSH_HOST   ssh target          (default root@72.60.65.251)
#   TELTNAUG_SSH_KEY    ssh private key     (default ~/.ssh/nagomiayako)
#   TELTNAUG_RELAY_DIR  relay dir on host   (default /opt/teltnaug-relay)
#
# Scope note: the game HTML itself is published to the static host by hand (no path
# for it is documented in this repo); this script codifies the documented relay flow.
set -euo pipefail
cd "$(dirname "$0")/.."

HOST="${TELTNAUG_SSH_HOST:-root@72.60.65.251}"
KEY="${TELTNAUG_SSH_KEY:-$HOME/.ssh/nagomiayako}"
RDIR="${TELTNAUG_RELAY_DIR:-/opt/teltnaug-relay}"

echo '== gate 1/3: game probes =='
if ! bash tests/run_all.sh > /tmp/teltnaug-gate.log 2>&1; then
  echo 'FAIL game probes — tail of output:'; tail -8 /tmp/teltnaug-gate.log; exit 1
fi
echo 'ok: game probes green'

echo '== gate 2/3: relay unit tests =='
if ! (cd server && npm ci --no-audit --no-fund --silent && npm test) > /tmp/teltnaug-relay-gate.log 2>&1; then
  echo 'FAIL relay tests — tail of output:'; tail -8 /tmp/teltnaug-relay-gate.log; exit 1
fi
echo 'ok: relay tests green'

echo '== gate 3/3: syntax check (node --check on extracted game JS) =='
sed -n '/^<script>/,/^<\/script>/p' teltnaug.html | sed '1d;$d' > /tmp/teltnaug-gate.js
node --check /tmp/teltnaug-gate.js
echo 'ok: game JS parses'

if [ "${1:-}" = "gates" ]; then echo 'gates-only run — nothing deployed'; exit 0; fi

echo "== deploy: relay -> $HOST:$RDIR =="
scp -i "$KEY" server/relay.mjs server/package.json server/Dockerfile "$HOST:$RDIR/"
ssh -i "$KEY" "$HOST" \
  "docker build -q -t teltnaug-relay $RDIR && \
   docker rm -f teltnaug-relay && \
   docker run -d --name teltnaug-relay --network teltnaug-net \
     --network-alias teltnaug-relay --restart unless-stopped teltnaug-relay"

echo '== post-deploy: public end-to-end smoke =='
(cd server && node smoke.mjs)
echo 'deployed. verify: curl -sk https://erickorth.com/teltnaug-ws  (expect 426 Upgrade Required)'