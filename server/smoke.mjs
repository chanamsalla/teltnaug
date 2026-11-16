// smoke.mjs — end-to-end smoke test against a deployed relay (default: production URL)
// usage: node smoke.mjs [wss://host/path]
import { WebSocket } from 'ws';
import { randomBytes } from 'node:crypto';
const BASE = (process.argv[2] || 'wss://erickorth.com/teltnaug-ws').replace(/\/+$/, '');
const CODE = Array.from(randomBytes(4)).map(b => 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'[b % 32]).join('');
const C = path => new Promise((res, rej) => {
  const ws = new WebSocket(BASE + path);
  const q = [], w = [];
  ws.on('message', b => { const m = JSON.parse(b.toString()); w.length ? w.shift()(m) : q.push(m); });
  const next = () => new Promise((rr, rj) => {
    const t = setTimeout(() => rj(new Error('timeout waiting for message on ' + path)), 8000);
    const go = m => { clearTimeout(t); rr(m); };
    q.length ? go(q.shift()) : w.push(go);
  });
  ws.on('open', () => res({ ws, next, send: o => ws.send(JSON.stringify(o)) }));
  ws.on('error', rej);
});
const log = (...a) => console.log(...a);
log(`smoke -> ${BASE}/r/${CODE}`);
const h = await C('/r/' + CODE);
log('host:', JSON.stringify(await h.next()));
const g = await C('/r/' + CODE);
log('guest:', JSON.stringify(await g.next()));
log('host got:', JSON.stringify(await h.next()));
g.send({ t: 'hello', v: 1 });
log('host received hello:', JSON.stringify(await h.next()));
h.send({ t: 'welcome', v: 1 });
log('guest received welcome:', JSON.stringify(await g.next()));
const third = await C('/r/' + CODE);
log('third:', JSON.stringify(await third.next()));
const gdc = g.next();
h.ws.close();
log('guest got:', JSON.stringify(await gdc));
await new Promise(r => g.ws.on('close', r));
log('SMOKE_OK');
process.exit(0);
