// relay.test.mjs — node:test suite for the dumb room relay
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebSocket } from 'ws';
import { startRelay } from './relay.mjs';

function listen(r) {
  return new Promise(res => {
    if (r.wss.address() && r.wss.address().port) return res(r.wss.address().port);
    r.wss.on('listening', () => res(r.wss.address().port));
  });
}
function client(port, path) {
  return new Promise((res, rej) => {
    const ws = new WebSocket(`ws://127.0.0.1:${port}${path}`);
    const q = [], waiters = [];
    ws.on('message', b => { const m = JSON.parse(b.toString()); waiters.length ? waiters.shift()(m) : q.push(m); });
    const next = () => new Promise((rr, rj) => {
      const t = setTimeout(() => rj(new Error('next() watchdog: no message within 4s')), 4000);
      const go = m => { clearTimeout(t); rr(m); };
      q.length ? go(q.shift()) : waiters.push(go);
    });
    ws.on('open', () => res({ ws, next, send: o => ws.send(JSON.stringify(o)) }));
    ws.on('error', rej);
  });
}
const closed = ws => new Promise(res => ws.on('close', res));

test('first joiner becomes host with room ack', async () => {
  const r = startRelay(0); const port = await listen(r);
  const h = await client(port, '/r/ABCD');
  assert.deepEqual(await h.next(), { t: 'room', code: 'ABCD', role: 'host' });
  await r.close();
});

test('second joiner becomes guest; host gets hi', async () => {
  const r = startRelay(0); const port = await listen(r);
  const h = await client(port, '/r/ABCD'); await h.next();
  const g = await client(port, '/r/ABCD');
  assert.deepEqual(await g.next(), { t: 'room', code: 'ABCD', role: 'guest' });
  assert.deepEqual(await h.next(), { t: 'hi', code: 'ABCD' });
  await r.close();
});

test('bidirectional relay of arbitrary JSON', async () => {
  const r = startRelay(0); const port = await listen(r);
  const h = await client(port, '/r/WXYZ'); await h.next();
  const g = await client(port, '/r/WXYZ'); await g.next(); await h.next();
  g.send({ t: 'in', l: 1 });
  assert.deepEqual(await h.next(), { t: 'in', l: 1 });
  h.send({ t: 's', lv: 3, e: [1, 2, 3] });
  assert.deepEqual(await g.next(), { t: 's', lv: 3, e: [1, 2, 3] });
  await r.close();
});

test('third joiner refused with full', async () => {
  const r = startRelay(0); const port = await listen(r);
  const h = await client(port, '/r/FULL'); await h.next();
  const g = await client(port, '/r/FULL'); await g.next(); await h.next();
  const t3 = await client(port, '/r/FULL');
  assert.deepEqual(await t3.next(), { t: 'full' });
  await closed(t3.ws); // and closed
  await r.close();
});

test('host disconnect → dc to guest, both closed, room reusable', async () => {
  const r = startRelay(0); const port = await listen(r);
  const h = await client(port, '/r/GONE'); await h.next();
  const g = await client(port, '/r/GONE'); await g.next(); await h.next();
  const gDc = g.next();
  h.ws.close();
  assert.deepEqual(await gDc, { t: 'dc' });
  await closed(g.ws);
  const h2 = await client(port, '/r/GONE'); // room deleted → fresh host can take the code
  assert.deepEqual(await h2.next(), { t: 'room', code: 'GONE', role: 'host' });
  await r.close();
});

test('bad path refused', async () => {
  const r = startRelay(0); const port = await listen(r);
  const c = await client(port, '/nope');
  assert.equal((await c.next()).t, 'bad');
  await closed(c.ws);
  await r.close();
});

test('codes case-normalized (abcd joins ABCD)', async () => {
  const r = startRelay(0); const port = await listen(r);
  const h = await client(port, '/r/AB2K'); await h.next();
  const g = await client(port, '/r/ab2k');
  assert.deepEqual(await g.next(), { t: 'room', code: 'AB2K', role: 'guest' });
  await r.close();
});
