import express from 'express';
import { createServer } from 'node:http';
import { randomInt, createHash } from 'node:crypto';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';
import { ExpressPeerServer } from 'peer';
import { WebSocketServer } from 'ws';
import { NETWORK_VERSION, ROOM_LIMIT, ALPHABET, CODE_PATTERN, messageBudget } from '../src/web-demo/network/protocol.js';
import { readConfig, opaque } from './network-config.mjs';
import { makeIceProvider } from './turn-provider.mjs';

const digest = (value) => createHash('sha256').update(value).digest('hex');
const failure = (code, status = 400) => Object.assign(new Error(code), { status });

export function createNetworkService(config = readConfig(), { now = Date.now, iceProvider = makeIceProvider(config, { now }) } = {}) {
  const app = express(), server = createServer(app);
  const rooms = new Map(), members = new Map(), tokens = new Map(), rate = new Map(), sockets = new Map(), upgrades = new Map();
  app.disable('x-powered-by');
  if (config.trustProxy) app.set('trust proxy', 1);
  app.use((req, res, next) => {
    res.set('Cache-Control', 'no-store');
    const origin = req.headers.origin;
    if (origin && !config.origins.includes(origin)) return res.status(403).json({ error: 'origin-denied' });
    if (origin) res.set({ 'Access-Control-Allow-Origin': origin, Vary: 'Origin',
      'Access-Control-Allow-Headers': 'Authorization, Content-Type', 'Access-Control-Allow-Methods': 'GET, POST, PATCH, DELETE, OPTIONS' });
    if (req.method === 'OPTIONS') return res.sendStatus(204);
    next();
  });
  app.use('/api', (req, res, next) => {
    const key = req.ip, time = now();
    let bucket = rate.get(key);
    if (!bucket && rate.size >= 4096) return res.status(429).json({ error: 'rate-limit' });
    if (!bucket || time - bucket.start > 60000) { bucket = { start: time, count: 0 }; rate.set(key, bucket); }
    if (++bucket.count > 240) return res.status(429).json({ error: 'rate-limit' });
    next();
  });
  app.use(express.json({ limit: '4kb', strict: true }));
  function expireMember(member) {
    if (!member) return;
    const room = rooms.get(member.code);
    members.delete(member.peerId); tokens.delete(member.tokenHash); room?.members.delete(member.peerId);
    sockets.get(member.peerId)?.close(1000, 'lease-expired'); sockets.delete(member.peerId);
    if (room?.hostId === member.peerId) {
      rooms.delete(room.code);
      for (const id of [...room.members]) { const m = members.get(id); if (m) expireMember(m); }
    }
  }
  function sweep() {
    const time = now();
    for (const member of members.values()) if (member.expiresAt <= time) expireMember(member);
    for (const room of rooms.values()) if (room.expiresAt <= time) expireMember(members.get(room.hostId));
    for (const [key, bucket] of rate) if (time - bucket.start > 60000) rate.delete(key);
  }
  const sweepTimer = setInterval(sweep, 5000); sweepTimer.unref();
  function authorize(req) {
    sweep();
    const bearer = /^Bearer ([A-Za-z0-9_-]{43})$/.exec(req.headers.authorization || '')?.[1];
    const member = bearer && members.get(tokens.get(digest(bearer)));
    if (!member) throw failure('session-expired', 401);
    return member;
  }
  const ready = () => config.turnReady || config.direct;
  app.get('/healthz', (req, res) => res.json({ service: 'cnd-network', network: NETWORK_VERSION, relayReady: config.turnReady }));
  app.get('/readyz', (req, res) => res.status(ready() ? 200 : 503).json({ ready: ready(), relayReady: config.turnReady,
    mode: config.direct ? 'development-direct' : 'internet', error: ready() ? undefined : 'relay-not-configured' }));
  async function addMember(room, host = false) {
    const token = opaque(), signalToken = opaque();
    // PeerJS rejects consecutive punctuation in IDs; hex is always compatible.
    const peerId = host ? `noclip-lvl0-${room.code}` : `cnd-${digest(opaque()).slice(0, 24)}`;
    const member = { peerId, signalToken, tokenHash: digest(token), code: room.code, expiresAt: now() + config.leaseMs };
    members.set(peerId, member); tokens.set(member.tokenHash, peerId); room.members.add(peerId);
    if (host) room.hostId = peerId;
    try {
      return { code: room.code, peerId, hostId: room.hostId, token, signalToken, network: NETWORK_VERSION,
        signal: { path: '/peerjs', key: 'cnd' }, leaseMs: config.leaseMs, ice: await iceProvider(peerId) };
    } catch { expireMember(member); throw failure('relay-provider-unavailable', 503); }
  }
  function checkVersions(body) {
    if (body?.network !== NETWORK_VERSION) throw failure('version-mismatch', 409);
    if (![body?.gameplay, body?.mapVersion].every((x) => typeof x === 'string' && x.length > 0 && x.length < 160)) throw failure('invalid-version');
  }
  app.post('/api/rooms', async (req, res) => {
    sweep(); checkVersions(req.body);
    if (!ready()) throw failure('relay-not-configured', 503);
    if (rooms.size >= config.maxRooms) throw failure('service-full', 503);
    let code;
    do { code = Array.from({ length: 5 }, () => ALPHABET[randomInt(ALPHABET.length)]).join(''); } while (rooms.has(code));
    const room = { code, gameplay: req.body.gameplay, mapVersion: req.body.mapVersion, locked: false,
      members: new Set(), expiresAt: now() + config.roomTtlMs };
    rooms.set(code, room);
    res.status(201).json(await addMember(room, true));
  });
  app.post('/api/rooms/:code/join', async (req, res) => {
    sweep(); checkVersions(req.body);
    if (!ready()) throw failure('relay-not-configured', 503);
    if (!CODE_PATTERN.test(req.params.code)) throw failure('invalid-code');
    const room = rooms.get(req.params.code);
    if (!room) throw failure('room-not-found', 404);
    if (room.gameplay !== req.body.gameplay || room.mapVersion !== req.body.mapVersion) throw failure('version-mismatch', 409);
    if (room.locked) throw failure('room-started', 409);
    if (room.members.size >= ROOM_LIMIT) throw failure('room-full', 409);
    res.status(201).json(await addMember(room));
  });
  app.post('/api/session/heartbeat', (req, res) => {
    const member = authorize(req);
    member.expiresAt = Math.min(now() + config.leaseMs, rooms.get(member.code).expiresAt);
    res.json({ expiresAt: member.expiresAt });
  });
  app.patch('/api/session/room', (req, res) => {
    const member = authorize(req), room = rooms.get(member.code);
    if (room.hostId !== member.peerId) throw failure('host-required', 403);
    if (typeof req.body?.locked !== 'boolean') throw failure('invalid-lock');
    room.locked = req.body.locked; res.json({ locked: room.locked });
  });
  app.post('/api/session/member-check', (req, res) => {
    const member = authorize(req), room = rooms.get(member.code);
    if (room.hostId !== member.peerId) throw failure('host-required', 403);
    res.json({ allowed: room.members.has(req.body?.peerId) });
  });
  app.delete('/api/session/member/:peerId', (req, res) => {
    const member = authorize(req), room = rooms.get(member.code), target = members.get(req.params.peerId);
    if (room.hostId !== member.peerId) throw failure('host-required', 403);
    if (target && target.code === member.code && target.peerId !== member.peerId) expireMember(target);
    res.sendStatus(204);
  });
  app.get('/api/ice', async (req, res) => {
    const member = authorize(req);
    if (!ready()) throw failure('relay-not-configured', 503);
    try { res.json(await iceProvider(member.peerId)); }
    catch { throw failure('relay-provider-unavailable', 503); }
  });
  app.delete('/api/session', (req, res) => { expireMember(authorize(req)); res.sendStatus(204); });
  const peerServer = ExpressPeerServer(server, { path: '/', key: 'cnd', allow_discovery: false,
    proxied: config.trustProxy, concurrent_limit: config.maxRooms * ROOM_LIMIT,
    alive_timeout: 60000, expire_timeout: 10000,
    createWebSocketServer: (options) => {
      const ws = new WebSocketServer({ ...options, maxPayload: 128 * 1024,
        verifyClient: ({ req }, done) => {
          sweep();
          const url = new URL(req.url, 'http://local');
          const member = members.get(url.searchParams.get('id'));
          if (!member || member.signalToken !== url.searchParams.get('token') ||
              (req.headers.origin && !config.origins.includes(req.headers.origin))) return done(false, 403);
          if (upgrades.has(member.peerId)) return done(false, 409);
          const cleanup = setTimeout(() => { upgrades.delete(member.peerId); done(false, 503); }, 5000);
          upgrades.set(member.peerId, cleanup);
          const previous = sockets.get(member.peerId);
          // Wait for PeerServer's old-socket close handler to remove its realm
          // entry; otherwise its reconnect path never sends the OPEN packet.
          if (previous && previous.readyState !== 3) {
            previous.once('close', () => { if (upgrades.has(member.peerId)) done(true); });
            previous.terminate();
          } else done(true);
        } });
      ws.on('connection', (socket, req) => {
        const id = new URL(req.url, 'http://local').searchParams.get('id');
        clearTimeout(upgrades.get(id)); upgrades.delete(id);
        sockets.get(id)?.terminate(); // Only one live socket per leased identity, including reconnects.
        sockets.set(id, socket);
        const member = members.get(id); if (!member) { socket.terminate(); return; } member.signalBudget ||= messageBudget();
        socket.on('message', () => { if (members.get(id) !== member || !member.signalBudget()) socket.terminate(); });
        socket.on('close', () => { if (sockets.get(id) === socket) sockets.delete(id); });
      });
      return ws;
    } });
  peerServer.on('error', () => {}); // Never log raw messages containing credentials/SDP.
  peerServer.on('message', (client, message) => {
    // PeerServer dispatches this event before forwarding the same message.
    // Leased peers can signal only other members of their own room.
    const from = members.get(client.getId()), to = members.get(message.dst);
    if (!from || client.getSocket()?.readyState !== 1) { message.type = 'IGNORED'; return; }
    if (message.type !== 'HEARTBEAT' && (!from || !to || from.code !== to.code)) {
      delete message.dst;
      message.type = 'IGNORED';
    }
  });
  app.use('/peerjs', peerServer);
  if (config.staticDir) app.use(express.static(resolve(config.staticDir), { maxAge: '1h', setHeaders: (res) => res.set('Cache-Control', 'public, max-age=3600') }));
  app.use((err, req, res, next) => {
    if (res.headersSent) return next(err);
    const status = err.status || 500;
    res.status(status).json({ error: status === 500 ? 'internal-error' : err.type === 'entity.too.large' ? 'body-too-large' : err.message });
  });
  async function close() {
    clearInterval(sweepTimer);
    for (const timer of upgrades.values()) clearTimeout(timer); upgrades.clear();
    for (const socket of sockets.values()) socket.terminate();
    await new Promise((done) => server.close(done));
  }
  return { app, server, close, sweep, counts: () => ({ rooms: rooms.size, members: members.size }) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  const service = createNetworkService();
  service.server.listen(Number(process.env.PORT || 8787), process.env.HOST || '0.0.0.0', () => console.log('cnd-network listening'));
  for (const signal of ['SIGTERM', 'SIGINT']) process.once(signal, () => { service.close().finally(() => process.exit(0)); });
}
