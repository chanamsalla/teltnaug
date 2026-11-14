// headless smoke test: stub DOM/canvas, run frames, simulate input
const handlers = {};
global.addEventListener = (t, f) => { handlers[t] = f; };
const canvas = {
  width: 960, height: 624, style: {},
  getContext: () => ctxProxy,
  addEventListener: (t, f) => { handlers[t] = f; },
};
const ctxProxy = new Proxy({ canvas }, {
  get(t, p) {
    if (p === 'canvas') return canvas;
    if (p === 'measureText') return () => ({ width: 10 });
    if (!(p in t)) t[p] = (...a) => ({ addColorStop() {}, width: 10 });
    return t[p];
  },
  set(t, p, v) { t[p] = v; return true; },
});
global.document = { getElementById: () => canvas, addEventListener: (t, f) => { handlers[t] = f; } };
global.window = global;
let rafCb = null;
global.requestAnimationFrame = (cb) => { rafCb = cb; return 1; };

require('./gauntlet.js');

let t = 0;
const step = (n) => { for (let i = 0; i < n; i++) { t += 16; const cb = rafCb; cb(t); } };
const press = (k) => handlers.keydown({ key: k, preventDefault() {} });
const release = (k) => handlers.keyup({ key: k, preventDefault() {} });

const results = [];
const snap = () => {
  const g = globalThis.__dbg();
  return { state: g.state, lvl: g.level, rooms: g.rooms && g.rooms.length, doors: g.doors && g.doors.length,
    locked: g.doors && g.doors.filter(d => d.locked).length, items: g.items && g.items.length,
    enemies: g.enemies && g.enemies.length, gold: g.player && g.player.gold,
    keys: g.player && g.player.keys, hp: g.player && Math.round(g.player.hp),
    px: g.player && Math.round(g.player.x), py: g.player && Math.round(g.player.y) };
};

step(10);
results.push(['title', snap()]);

press('1'); // warrior
step(5);
const s1 = snap();
results.push(['level1 start', s1]);

// walk right for a while
press('ArrowRight'); step(90); release('ArrowRight');
const s2 = snap();
results.push(['after walk', s2]);
console.log('moved:', s2.px !== s1.px || s2.py !== s1.py);

// mash attack for 20 simulated seconds, let spawners fill the level
const DIRS = ['ArrowRight','ArrowDown','ArrowLeft','ArrowUp'];
let attacks = 0;
let held = null;
for (let i = 0; i < 1200; i++) {
  if (i % 12 === 0) { press(' '); attacks++; }
  if (i % 12 === 6) release(' ');
  if (i % 60 === 0) {
    if (held) release(held);
    held = DIRS[(i / 60) % 4 | 0];
    press(held);
  }
  step(1);
}
if (held) release(held);
results.push(['after ~20s combat', snap()]);
console.log('attacks mashed:', attacks);

// teleport to grail room, then walk onto the grail
let g = globalThis.__dbg();
const gr = g.grailRoom;
g.player.x = (gr.x + gr.w / 2) * 32;
g.player.y = (gr.y + gr.h / 2) * 32;
step(10);
g = globalThis.__dbg();
const grail = g.items.find(i => i.type === 'grail');
let heldK = [];
for (let i = 0; i < 400 && grail && g.items.includes(grail); i++) {
  g.player.invuln = 1;
  const dx = grail.x - g.player.x, dy = grail.y - g.player.y;
  const want = new Set([...(dx>2?['ArrowRight']:dx<-2?['ArrowLeft']:[]),...(dy>2?['ArrowDown']:dy<-2?['ArrowUp']:[])]);
  for (const k of heldK) if (!want.has(k)) release(k);
  for (const k of want) if (!heldK.includes(k)) press(k);
  heldK = [...want];
  step(1); g = globalThis.__dbg();
}
for (const k of heldK) release(k);
results.push(['grail touched', Object.assign(snap(), {picked: !g.items.includes(grail)})]);
if (g.state === 'cards') { press('1'); step(2); } // pick a boon, then the descent resumes
step(220); // wait out transition (2.6s)
const s4 = snap();
results.push(['level 2', s4]);

// kill player repeatedly to test game over path
for (let i = 0; i < 5; i++) {
  const gg = globalThis.__dbg();
  gg.player.invuln = 0; gg.player.hp = 1;
  gg.player.x = gg.enemies.length ? gg.enemies[0].x : gg.player.x; // may drain instead
  gg.player.hp = 0; gg.enemies.push({ type: 'skeleton', x: gg.player.x, y: gg.player.y, r: 11, spd: 0, dmg: 50, hp: 999, sc: 99, wx: 0, wt: 9, kbx: 0, kby: 0, hit: 0, ang: 0 });
  step(4);
}
results.push(['after deaths', snap()]);
press('Enter'); step(2);
results.push(['after enter', snap()]);

console.log(JSON.stringify(results, null, 1));
const ok = s4.lvl === 2 && s4.state === 'play';
console.log(ok ? 'SMOKE_OK' : 'SMOKE_CHECK_FAILED');

