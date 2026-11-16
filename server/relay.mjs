// relay.mjs — dumb WebSocket pipe for Teltnaug online co-op.
// First client to join /r/<CODE> becomes the host, second becomes the guest, third is refused.
// It forwards every message peer-to-peer verbatim (JSON or anything) and never parses game traffic.
// Protocol metadata it emits: {t:'room',code} ack | {t:'hi',code} to host when guest arrives |
// {t:'full'} + close for a third joiner | {t:'dc'} to the survivor when a peer disconnects.
import { WebSocketServer } from 'ws';

export const V = 1; // must match NETVER in teltnaug.html

export function startRelay(port = Number(process.env.PORT || 8790), host = '127.0.0.1') {
  const wss = new WebSocketServer({ port, host });
  const rooms = new Map(); // code -> {host, guest}

  const send = (ws, obj) => { if (ws && ws.readyState === 1) ws.send(JSON.stringify(obj)); };
  const codeOf = (reqUrl) => {
    const m = /^\/r\/([A-Za-z0-9]{1,12})$/.exec(reqUrl || '');
    return m ? m[1].toUpperCase() : null;
  };

  wss.on('connection', (ws, req) => {
    const code = codeOf(req.url);
    ws.isAlive = true;
    if (!code) { send(ws, { t: 'bad', why: 'use /r/<CODE>' }); ws.close(); return; }

    let room = rooms.get(code);
    if (!room) {
      room = {}; rooms.set(code, room);
      room.host = ws; ws.role = 'host';
      send(ws, { t: 'room', code, role: 'host' });
    } else if (!room.guest || room.guest.readyState !== 1) {
      room.guest = ws; ws.role = 'guest';
      send(ws, { t: 'room', code, role: 'guest' });
      send(room.host, { t: 'hi', code });
    } else {
      send(ws, { t: 'full' }); ws.rejected = true; ws.close(); return;
    }

    ws.on('message', (buf) => {
      const peer = ws.role === 'host' ? room.guest : room.host;
      if (peer && peer.readyState === 1) peer.send(buf.toString(), { binary: false });
    });
    ws.on('close', () => {
      if (ws.rejected) return; // refused third-joiner: never touches the room
      if (rooms.get(code) !== room) return; // already cleaned up
      rooms.delete(code); // v1: either peer leaving ends the room; survivor returns to title
      const survivor = ws.role === 'host' ? room.guest : room.host;
      if (survivor && survivor !== ws && survivor.readyState === 1) { send(survivor, { t: 'dc' }); survivor.close(); }
    });
  });

  // liveness sweep: drop dead sockets so rooms never wedge on a half-open peer
  const sweeper = setInterval(() => {
    for (const ws of wss.clients) {
      if (!ws.isAlive) { ws.terminate(); continue; }
      ws.isAlive = false; ws.ping();
    }
  }, 15000);
  wss.on('connection', ws => { ws.isAlive = true; ws.on('pong', () => { ws.isAlive = true; }); });
  wss.on('close', () => clearInterval(sweeper));

  return { wss, rooms, close: () => new Promise(res => {
    clearInterval(sweeper);
    for (const c of wss.clients) c.terminate(); // wss.close alone would hang waiting on live peers
    wss.close(res);
  }) };
}

if (process.argv[1] && process.argv[1].endsWith('relay.mjs')) {
  const r = startRelay(Number(process.env.PORT || 8790), process.env.BIND || '127.0.0.1'); // BIND=0.0.0.0 inside a container; never exposed on a host without a proxy
  console.log(`teltnaug relay listening on ws://${process.env.BIND || '127.0.0.1'}:${process.env.PORT || 8790}/r/<CODE>`);
}
