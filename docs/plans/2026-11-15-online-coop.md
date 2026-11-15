# Online Co-op Implementation Plan

**Goal:** Add internet two-player co-op to Gauntlet over a WebSocket relay on the VPS, keeping the game file dependency-free and local play 100% offline.

**Architecture:** Host-authoritative sync. The host runs the real simulation (zero changes to game logic). The guest is a thin terminal: it streams P2 key state up; the host broadcasts 20Hz JSON snapshots + per-level base64 map down; the guest renders snapshots and never simulates. A ~60-line dumb WebSocket relay (rooms, pair-two, forward, dc-notify) runs on the VPS behind existing caddy at `wss://erickorth.com/gauntlet-ws`.

**Tech Stack:** browser WebSocket (native), Node 20 + `ws` (relay only), systemd, caddy reverse_proxy.

**Key facts from recon (2026-11-15):**
- Input is global `keys{}`; P2 reads `j/k/i/l` + `u` attack (gauntlet.html:1035). Injection point for guest input: OR a parallel `vkeys{}` into that call.
- `G.map` is `Uint8Array(64*44)` = 2816B → base64 ~3.8KB, sent once per level. `dg` is spawn-AI only — host-side, NOT sent.
- P2 join flow exists: `G.pendingP2` → `p2pick` → numeric keys build `G.player2` (gauntlet.html:2004-2012). Extract to `pickP2(n)` for wire reuse.
- Cards: `chooseCard(i)` (gauntlet.html:597). xp cards target `G.xpP||G.player`; level-clear cards hit whole team. Online rule: if `G.xpP===G.player2`, the GUEST's wire pick decides; else host decides. Shop stays host-driven in v1 (team gold is P1-held anyway).
- Guest role must SKIP: `update()` simulation, meta writes (`hsAdd/dailyAdd/ach/metaSet/rushAdd`) — the host owns saves for net runs.

**Wire protocol (JSON, all messages have `t`):**
```
guest→relay→host:  {t:'hello',v:1}  |  {t:'cls',n:1..5}  |  {t:'in',j:0,k:0,i:0,l:0,u:0} (on change)
                   {t:'card',i:0..2}
host→relay→guest:  {t:'hi',v:1,lv,code}  |  {t:'m',b:<b64 map>} (per level)  |
                   {t:'s',...snapshot} (20Hz)  |  {t:'dc'} (relay, on peer loss)
relay→joiner:      {t:'room',code} on success | {t:'full'} + close (3rd joiner) | {t:'badv'} version reject
```
Version `v` must match `NETVER` in game and `V` in relay or the join is refused.

**Endpoint resolution:** `?net=` URL param → `localStorage.gauntlet_net_url` → default `wss://erickorth.com/gauntlet-ws`. Tests inject a mock via `__setNetFactory(fn)`.

---

### Task 1: Relay server + tests (repo-local)

**Files:** Create `server/relay.mjs`, `server/package.json`, `server/relay.test.mjs`
**Content:** dumb pipe: `Map<room,{host,guest}>`; first joiner=host, second=guest (sends `hi` to host, `room` to guest), third gets `full`+close; forward every message peer→peer; on close send `t:'dc'` to survivor and delete room. Bind `127.0.0.1:8790` default, port via `PORT` env. ~60 lines.
**Tests** (`node --test`): pair two clients, bidirectional relay, third rejected, dc-notify on disconnect, unknown room code as first joiner is host.
**Commit:** `feat(server): dumb WebSocket room relay for online co-op + tests`

### Task 2: Net transport layer + title UI (host/join/code entry)

**Files:** Modify `gauntlet.html`; Create `tests/netprobe.js`
**Content:** `NET` object: role, sock, code, `connect(url,room)`, `send(obj)`, `onMsg(m)`. Title screen new items: `H` host online, `J` join online. Code entry overlay: type A-Z0-9 (backspace/esc), show `GAUNTLET-XXXX` as typed. Host: random 4-char code from `ABCDEFGHJKMNPQRSTUVWXYZ23456789`, state `netwait`. Guest: on `room` → state `netwait`, waits for host run. `NETVER=1`. Expose `__net()` debug hook + `__setNetFactory(fn)` for mock transport.
**Tests:** code generator charset/length; code entry buffer; host/join transitions with mock transport; version reject path.
**Commit:** `feat(net): transport layer, host/join title UI with room codes`

### Task 3: Host — guest join → P2, input injection

**Files:** Modify `gauntlet.html` (extract `pickP2(n)` from keydown 2004-2012; `vkeys{}`; P2 input call reads `keys||vkeys`; on `hi`: `pendingP2=true` + `p2pick=true` unless in play → then Enter path)
**Content:** `t:'cls'` → `pickP2(n)` when p2pick. `t:'in'` → merge into `vkeys` (only j,k,i,l,u). Guest leave → remove P2 (`G.player2=null`, rebuild `G.players`, floater).
**Tests (netprobe):** hello+p2pick → cls → P2 exists on host with right class; `in` message with `l:1` walks P2 right over host frames; dc → P2 removed.
**Commit:** `feat(net): guest joins as P2, remote input drives host simulation`

### Task 4: Snapshots — host broadcast, guest render-only

**Files:** Modify `gauntlet.html`; Create `tests/snapprobe.js`
**Content:** Host: `snapT` accumulator in `frame()`; every 50ms build snapshot `{t:'s',st,lv,sc:G.score,pl:[players compact],en:[...],it:[...],pr:[...],rm:[rooms],dr:[doors],kp:G.keyPos?...,gq:grail bits}` — plain-object fields only, coords `Math.round`. On `buildLevel` (host net mode): send `t:'m'` with base64 map + theme index. Guest: `G.net.role==='guest'` → `frame()` skips `update()`, applies snapshots: rebuild `G.players/enemies/items/projs/doors/rooms` from arrays (plain objects suffice for draw), decode map into `G.map`. Guest draws exactly what host sent; guest sends `in` keys normally, class-pick sends `cls`.
**Tests:** snapshot JSON-safe (`JSON.stringify` no throw, no typed arrays) after real combat frames; guest apply: fake snapshot → guest G.enemies matches count/positions; guest frame() does not advance enemies without new snapshot; map round-trip b64→Uint8Array identical.
**Commit:** `feat(net): host-authoritative snapshots + guest render-only mode`

### Task 5: Guest UX, disconnects, meta isolation

**Files:** Modify `gauntlet.html`; extend `tests/netprobe.js`
**Content:** Guest overlays: waiting-for-host, `HOST DISCONNECTED` → title. Host side: guest gone → drop P2, keep solo run. `t:'badv'`/version mismatch → banner + refuse. Guard ALL meta writes with `isNetGuest()` (hsAdd/dailyAdd/ach/metaSet/rushAdd no-op on guest). Guest sees run-over screen from `st` transitions in snapshots.
**Tests:** dc message → host solo continues, P2 null; guest meta isolation (simulate over → guest localStorage untouched, host hs row added).
**Commit:** `feat(net): disconnect handling, guest overlays, meta-write isolation`

### Task 6: Cards over the wire

**Files:** Modify `gauntlet.html`; extend `tests/netprobe.js`
**Content:** Rule: card prompt while net guest lives → host broadcasts snapshot already containing `cardChoices`+`cardKind`+whose (`G.xpP===G.player2`). If `xpP===G.player2`, guest sends `{t:'card',i}` → host `chooseCard(i)`; else host keyboard decides. Team (level-clear) cards: host decides (v1 limitation, documented). Guest draws the card screen from snapshot fields.
**Tests:** xpP=P2 → guest card msg applies to player2 (stat delta), clears prompt; xpP=P1 → guest msg ignored.
**Commit:** `feat(net): card picks for the net guest routed through host`

### Task 7: Deploy relay to VPS + caddy route + public smoke

**Files:** Create `server/gauntlet-relay.service`, `docs/DEPLOY-RELAY.md`
**Content:** VPS `72.60.65.251` (ssh key `nagomiayako`): `git clone` or scp `server/` to `/opt/gauntlet-relay`, `npm ci --omit=dev`, systemd unit (user `nobody`, `Restart=always`, `PORT=8790`, bind 127.0.0.1), caddyfile route `handle /gauntlet-ws { reverse_proxy localhost:8790 }` on erickorth.com (inspect existing caddy layout first — container vs host), reload caddy. Smoke: node script with two ws clients vs `wss://erickorth.com/gauntlet-ws` → pair + relay + dc.
**Verify:** `curl -i https://erickorth.com/gauntlet-ws` → WS upgrade handshake (400/426-ish expected for non-WS GET; must NOT be 404).
**Commit:** `feat(deploy): relay systemd unit + caddy route + public smoke test`

### Task 8: Polish + final gate

**Files:** Modify `gauntlet.html`; README
**Content:** HUD net badge (role + RTT from `in`→`s` timing, ms, colored). Round snapshot coords to 1 decimal. `docs` note: shop is host-driven in v1. Full suite ×3 green, live browser smoke (preview), tag nothing (game untagged repo).
**Commit:** `feat(net): latency badge + online-coop docs; final gate`

---

## Standing constraints
- Full suite green 3× before EVERY commit (`tests/run_all.sh`).
- Local/offline play path must stay byte-identical in behavior (no net code runs unless `?net`/host/join used).
- Game file stays zero-dependency (native WebSocket only).
- Never restart openclaw-gateway mid-run (AGENTS.md — unrelated but standing).
