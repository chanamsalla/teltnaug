# Teltnaug relay — deployment

`wss://erickorth.com/teltnaug-ws` → caddy (`portfolio` container) → `teltnaug-relay` container (dumb WS room pipe, this directory).

## Layout
- VPS `72.60.65.251` (ssh key `nagomiayako`)
- Source lives in `/opt/teltnaug-relay/{relay.mjs,package.json,Dockerfile}` (scp'd from this repo dir)
- Docker network `teltnaug-net` joins `portfolio` (caddy) and `teltnaug-relay` (alias `teltnaug-relay`, port 8790, `BIND=0.0.0.0` inside the isolated container — no host port published)
- Caddyfile: host `/opt/portfolio/Caddyfile`, mounted **read-only single-file bind** into `portfolio` at `/etc/caddy/Caddyfile`. Route:

```
handle_path /teltnaug-ws* {
    reverse_proxy teltnaug-relay:8790
}
```

`handle_path` strips `/teltnaug-ws`, so the relay sees `/r/<CODE>` as designed.

## Redeploy
```bash
scp -i ~/.ssh/nagomiayako relay.mjs package.json Dockerfile root@72.60.65.251:/opt/teltnaug-relay/
ssh -i ~/.ssh/nagomiayako root@72.60.65.251 \
  'docker build -q -t teltnaug-relay /opt/teltnaug-relay && \
   docker rm -f teltnaug-relay && \
   docker run -d --name teltnaug-relay --network teltnaug-net \
     --network-alias teltnaug-relay --restart unless-stopped teltnaug-relay'
node smoke.mjs   # public end-to-end check
```

## Caddyfile editing — TWO traps, both hit in the field
1. `sed -i` replaces the file with a NEW inode; the container's single-file bind mount keeps serving the OLD content forever (`caddy reload` reloads old bytes, `grep` on the host lies about what the container sees). **Always edit inode-safe**: `sed ... file > /tmp/cf && cat /tmp/cf > file`. (If a file was already replaced by `sed -i`, only `docker restart portfolio` re-binds.)
2. `handle /path` matches the exact path only; subpaths like `/r/<CODE>` 404 at the file_server. Use `handle_path` (matches subtree AND strips the prefix).

## Verify / debug
- `curl -sk https://erickorth.com/teltnaug-ws` → `426 Upgrade Required` (reached relay, correct for non-WS GET). A `404` means the route regressed.
- `docker exec portfolio getent hosts teltnaug-relay` — DNS on the shared network.
- `docker logs teltnaug-relay` — boot line `listening on ws://0.0.0.0:8790`.
- Full behavioral test: `node smoke.mjs` (pairing, relay, third-refused, dc).

## Protocol
Relay never parses game traffic; it emits only `room`/`hi`/`full`/`bad`/`dc`. Game-level handshake (`hello`/`welcome` with `v`, mismatch → `badv`) is enforced end-to-end by the game; `NETVER` in teltnaug.html must equal the wire version both players run. v1 semantics: either peer leaving deletes the room and closes the survivor.
