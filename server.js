import express from 'express';
import { createServer } from 'node:http';
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Server } from 'socket.io';
import { mountCatalog } from './catalog.js';
import { mountInfo, notFoundPage } from './info.js';
import { openRoomStore } from './room-store.js';

const app = express();
const server = createServer(app);
const trustProxy = ['1', 'true', 'yes'].includes(String(process.env.TRUST_PROXY ?? '').toLowerCase());
if (trustProxy) app.set('trust proxy', 1);
const io = new Server(server, { maxHttpBufferSize: 16_384 });
const roomStore = openRoomStore();
const idleMinutes = Number(process.env.ROOM_IDLE_MINUTES ?? 1440);
if (!Number.isInteger(idleMinutes) || idleMinutes < 1) throw new Error('ROOM_IDLE_MINUTES pozitif bir tam sayı olmalı.');
const idleWindow = idleMinutes * 60_000;
const ownerGrace = 25_000;
const rooms = new Map(roomStore.load(Date.now()).map((room) => [room.code, {
  ...room, guests: new Map(), members: new Map(room.members), host: null, screen: null, screenAudio: false,
  queue: room.queue ?? [], admissionPaused: room.admissionPaused ?? false, muted: new Set(room.muted),
}]));
const derive = promisify(scrypt);
const tokenDigest = (token) => createHash('sha256').update(token).digest('hex');
const clean = (value, limit) => typeof value === 'string' ? value.trim().slice(0, limit) : '';
const modes = new Set(['youtube', 'screen', 'link', 'film']);
const reactions = new Set(['❤️', '😂', '👏', '😮', '🔥']);
const iceServers = [{ urls: 'stun:stun.l.google.com:19302' }];
if (process.env.TURN_URL && process.env.TURN_USERNAME && process.env.TURN_CREDENTIAL) {
  iceServers.push({ urls: process.env.TURN_URL.split(','), username: process.env.TURN_USERNAME, credential: process.env.TURN_CREDENTIAL });
}

const view = (room) => ({
  code: room.code,
  title: room.title,
  host: room.host,
  access: room.access,
  locked: Boolean(room.password),
  mode: room.mode,
  sharedControls: room.sharedControls,
  admissionPaused: room.admissionPaused,
  screen: room.screen,
  screenAudio: room.screenAudio,
  guests: [...room.guests].map(([id, { name, mic, camera, member }]) => ({
    id, key: publicKey(member), name, mic, camera, chatMuted: room.muted.has(member),
  })),
  playback: room.playback,
  queue: room.queue.map(({ id, title, provider, by }) => ({ id, title, provider, by })),
  messages: room.messages,
  now: Date.now(),
});
const discover = () => [...rooms.values()]
  .filter((room) => room.access === 'public' && !room.admissionPaused && room.guests.size > 0)
  .slice(-50).reverse()
  .map(({ code, title, mode, guests }) => ({ code, title, mode, guests: guests.size }));
const broadcast = (room) => io.to(room.code).emit('room', view(room));
const updateDiscovery = (room) => { if (room.access === 'public') io.to('lobby').emit('public-rooms', discover()); };
const canControl = (room, socket) => room && (room.host === socket.id || room.sharedControls);
const publicKey = (member) => member ? createHash('sha256').update('public:' + member).digest('base64url').slice(0, 12) : null;

// Small fixed-window limiter keyed by client address.
function createLimiter(limit, windowMs) {
  const hits = new Map();
  const sweep = setInterval(() => {
    const now = Date.now();
    for (const [key, entry] of hits) if (entry.reset <= now) hits.delete(key);
  }, windowMs);
  sweep.unref();
  return {
    blocked(key) {
      const entry = hits.get(key);
      return Boolean(entry && entry.reset > Date.now() && entry.count >= limit);
    },
    hit(key) {
      const now = Date.now();
      const entry = hits.get(key);
      if (!entry || entry.reset <= now) hits.set(key, { count: 1, reset: now + windowMs });
      else entry.count += 1;
    },
  };
}
const roomCreation = createLimiter(Number(process.env.ROOM_CREATE_LIMIT ?? 30), 10 * 60_000);
const passwordFailures = createLimiter(10, 10 * 60_000);
// Behind a trusted proxy, prefer Cloudflare's client header, then the hop the proxy appended last.
const clientAddress = (socket) => {
  if (trustProxy) {
    const { 'cf-connecting-ip': cloudflare, 'x-forwarded-for': forwarded } = socket.handshake.headers;
    if (typeof cloudflare === 'string' && cloudflare.trim()) return cloudflare.trim();
    const last = typeof forwarded === 'string' ? forwarded.split(',').at(-1).trim() : '';
    if (last) return last;
  }
  return socket.handshake.address || 'unknown';
};

const contentSecurityPolicy = [
  "default-src 'self'",
  "script-src 'self' https://www.youtube.com https://s.ytimg.com",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob: https:",
  "media-src 'self' blob: data: mediastream: https: http:",
  "connect-src 'self' https: http: ws: wss:",
  'frame-src https://www.youtube.com https://www.youtube-nocookie.com',
  "worker-src 'self' blob:",
  "font-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join('; ');

app.disable('x-powered-by');
app.use((_req, res, next) => {
  res.set({
    'Content-Security-Policy': contentSecurityPolicy,
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'X-Frame-Options': 'SAMEORIGIN',
    'Cross-Origin-Opener-Policy': 'same-origin',
    'Permissions-Policy': 'camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(), usb=()',
  });
  next();
});
app.get('/healthz', (_req, res) => {
  res.set('Cache-Control', 'no-store');
  try {
    roomStore.ready();
    res.json({ status: 'ok' });
  } catch { res.status(503).json({ status: 'unavailable' }); }
});
mountCatalog(app);
mountInfo(app);
app.get('/vendor/hls.js', (_req, res) => res.sendFile(fileURLToPath(new URL('./node_modules/hls.js/dist/hls.min.js', import.meta.url))));
app.use(express.static(fileURLToPath(new URL('./public', import.meta.url)), {
  setHeaders(res, path) {
    if (/\.(?:png|svg|mp4|webmanifest)$/.test(path)) res.set('Cache-Control', 'public, max-age=86400');
  },
}));
app.get('/oda/:code', (_req, res) => res.set('X-Robots-Tag', 'noindex').sendFile(fileURLToPath(new URL('./public/index.html', import.meta.url))));
const notFound = notFoundPage();
app.use((req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Bulunamadı.' });
  res.status(404).type('html').send(notFound);
});

async function passwordRecord(password) {
  const salt = randomBytes(16).toString('hex');
  return { salt, hash: (await derive(password, salt, 32)).toString('hex') };
}

function savedPlayback(playback, now) {
  if (!playback) return null;
  const elapsed = playback.playing ? Math.max(0, now - playback.updated) / 1000 : 0;
  return { ...playback, position: playback.position + elapsed, updated: now, playing: false };
}

function saveRoom(room) {
  const now = Date.now();
  const { code, title, mode, access, owner, password, messages, sharedControls, queue, admissionPaused } = room;
  const expiresAt = now + idleWindow;
  roomStore.save({
    code, title, mode, access, owner, password, messages, sharedControls, queue, admissionPaused, muted: [...room.muted],
    members: [...room.members], playback: savedPlayback(room.playback, now),
  }, expiresAt);
  room.expiresAt = expiresAt;
}

function findRoom(code) {
  const room = rooms.get(code);
  if (!room || room.guests.size || room.expiresAt > Date.now()) return room;
  rooms.delete(code);
  roomStore.remove(code);
  return undefined;
}

function assignOwner(room, id) {
  clearTimeout(room.ownerTimer);
  room.ownerTimer = null;
  room.host = id ?? null;
  room.owner = room.guests.get(id)?.member ?? null;
  room.muted.delete(room.owner);
}

function forgetMember(room, member) {
  room.members.delete(member);
  room.muted.delete(member);
}

function clearScreen(room) {
  room.screen = null;
  room.screenAudio = false;
}

function scheduleOwnerTransfer(room) {
  if (room.ownerTimer || !room.guests.size) return;
  room.ownerTimer = setTimeout(() => {
    assignOwner(room, room.guests.keys().next().value);
    saveRoom(room);
    broadcast(room);
  }, ownerGrace);
  room.ownerTimer.unref();
}

function leave(socket, voluntary = false) {
  const room = rooms.get(socket.data.code);
  if (!room) return;
  const member = room.guests.get(socket.id)?.member;
  delete socket.data.code;
  delete socket.data.resume;
  socket.leave(room.code);
  if (socket.connected) socket.join('lobby');
  room.guests.delete(socket.id);
  if (voluntary) forgetMember(room, member);
  if (room.screen === socket.id) clearScreen(room);
  if (room.guests.size === 0) {
    clearTimeout(room.ownerTimer);
    room.ownerTimer = null;
    room.host = null;
    if (voluntary && room.owner === member) room.owner = null;
    room.playback = savedPlayback(room.playback, Date.now());
  } else if (room.host === socket.id) {
    if (voluntary) assignOwner(room, room.guests.keys().next().value);
    else {
      room.host = null;
      scheduleOwnerTransfer(room);
    }
  }
  saveRoom(room);
  broadcast(room);
  updateDiscovery(room);
}

function enter(socket, room, name, reply, resume = '') {
  if (!socket.connected) return;
  const sameRoom = socket.data.code === room.code;
  if (!sameRoom) leave(socket, true);
  const token = resume || (sameRoom && socket.data.resume) || randomBytes(32).toString('base64url');
  const member = tokenDigest(token);
  const previousId = [...room.guests.keys()].find((id) => id !== socket.id && room.guests.get(id).member === member);
  if (previousId) {
    const old = io.sockets.sockets.get(previousId);
    old?.emit('session-replaced', room.code);
    if (old) leave(old);
  }

  socket.data.code = room.code;
  socket.data.resume = token;
  socket.leave('lobby');
  socket.join(room.code);
  room.guests.set(socket.id, { mic: false, camera: false, ...room.guests.get(socket.id), name, member });
  room.members.delete(member);
  room.members.set(member, name);
  if (room.members.size > 100) {
    const online = new Set([...room.guests.values()].map((guest) => guest.member));
    const stale = [...room.members.keys()].find((key) => key !== room.owner && !online.has(key));
    if (stale) forgetMember(room, stale);
  }
  if (!room.owner || room.owner === member) assignOwner(room, socket.id);
  else if (!room.host) scheduleOwnerTransfer(room);
  saveRoom(room);
  reply({ room: view(room), iceServers, resume: token });
  socket.to(room.code).emit('room', view(room));
  updateDiscovery(room);
}

function startSeconds(value) {
  if (/^\d+$/.test(value)) return Math.min(86400, Number(value));
  const parts = /^(?:(\d+)h)?(?:(\d+)m)?(?:(\d+)s)?$/i.exec(value);
  return parts ? Math.min(86400, (Number(parts[1]) || 0) * 3600 + (Number(parts[2]) || 0) * 60 + (Number(parts[3]) || 0)) : 0;
}

function mediaSource(value) {
  if (typeof value !== 'string' || value.length > 2048) return null;
  let url;
  try { url = new URL(value.trim()); } catch { return null; }
  if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password) return null;

  const hostname = url.hostname.replace(/^(?:www\.|m\.)/, '');
  const [, path, segment] = url.pathname.split('/');
  if (hostname === 'youtu.be' || hostname === 'youtube.com') {
    const id = hostname === 'youtu.be' ? path : path === 'watch' ? url.searchParams.get('v') :
      ['embed', 'shorts', 'live'].includes(path) ? segment : null;
    const offset = url.searchParams.get('t') ?? url.searchParams.get('start') ?? new URLSearchParams(url.hash.slice(1)).get('t') ?? '';
    return /^[\w-]{11}$/.test(id ?? '') ? { kind: 'youtube', url: id, position: startSeconds(offset), live: path === 'live' } : null;
  }

  if (/\.m3u8$/i.test(url.pathname)) return { kind: 'hls', url: url.href };
  if (/\.(?:mp4|webm)$/i.test(url.pathname)) return { kind: 'video', url: url.href };
  return null;
}

function activateSource(room, source, title, playing = false) {
  const previousMode = room.mode;
  if ((room.mode === 'link' && source.kind === 'youtube') || (room.mode === 'youtube' && source.kind !== 'youtube')) {
    room.mode = source.kind === 'youtube' ? 'youtube' : 'link';
  }
  room.playback = {
    position: 0, ...source, title, playing, ended: false, revision: 0,
    updated: Date.now(), version: (room.playback?.version ?? 0) + 1,
  };
  saveRoom(room);
  broadcast(room);
  if (previousMode !== room.mode) updateDiscovery(room);
}

function joinError(room, socket) {
  if (socket.data.expelled?.has(room.code)) return 'Oda sahibi seni bu odadan çıkardı.';
  if (room.guests.has(socket.id)) return null;
  if (room.admissionPaused) return 'Oda şu anda yeni katılımcı kabul etmiyor.';
  if (room.guests.size >= 12) return 'Bu oda dolu.';
  return null;
}

io.on('connection', (socket) => {
  socket.join('lobby');
  socket.emit('public-rooms', discover());
  socket.on('room-clock', (reply) => { if (typeof reply === 'function') reply(Date.now()); });
  socket.on('create-room', async (data, callback) => {
    if (typeof callback !== 'function') return;
    const title = clean(data?.title, 60);
    const name = clean(data?.name, 24);
    if (!title || !name) return callback({ error: 'Oda adını ve görünen adını yaz.' });
    const access = data?.access === 'public' ? 'public' : 'invite';
    const demo = data?.demo === true;
    const mode = demo ? 'link' : modes.has(data?.mode) ? data.mode : 'youtube';
    const password = access === 'invite' ? clean(data?.password, 32) : '';
    if (socket.data.creating) return callback({ error: 'Oda oluşturuluyor.' });
    const address = clientAddress(socket);
    if (roomCreation.blocked(address)) return callback({ error: 'Kısa sürede çok fazla oda açıldı. Birkaç dakika sonra tekrar dene.' });
    roomCreation.hit(address);
    let locked;
    socket.data.creating = true;
    try { locked = password ? await passwordRecord(password) : null; }
    catch { return callback({ error: 'Oda parolası kaydedilemedi. Tekrar dene.' }); }
    finally { socket.data.creating = false; }
    if (!socket.connected) return;
    if (rooms.size >= 1000) return callback({ error: 'Şu anda yeni oda açılamıyor. Birazdan tekrar dene.' });
    let code;
    do { code = randomBytes(6).toString('hex').toUpperCase(); } while (rooms.has(code));
    const room = {
      code, title, mode, access, host: null, owner: null, members: new Map(), guests: new Map(), messages: [],
      password: locked,
      playback: demo ? {
        kind: 'video', url: '/demo/ayni-kare.mp4', playing: false, ended: false, position: 0,
        revision: 0, updated: Date.now(), version: 1,
      } : null,
      screen: null, screenAudio: false, sharedControls: false, admissionPaused: false, queue: [], muted: new Set(),
    };
    rooms.set(code, room);
    enter(socket, room, name, callback);
  });

  socket.on('join-room', async (data, callback) => {
    if (typeof callback !== 'function') return;
    const room = findRoom(clean(data?.code, 12).toUpperCase());
    const name = clean(data?.name, 24);
    if (!room || !name) return callback({ error: 'Oda bulunamadı. Davet bağlantısını ve görünen adını kontrol et.' });
    const currentError = joinError(room, socket);
    if (currentError) return callback({ error: currentError });
    const password = clean(data?.password, 32);
    if (room.password && !room.guests.has(socket.id)) {
      if (!password) return callback({ error: 'Bu oda için parola gerekli.', locked: true });
      const attempt = clientAddress(socket) + '/' + room.code;
      if (passwordFailures.blocked(attempt)) return callback({ error: 'Çok fazla hatalı parola denemesi. Birkaç dakika sonra tekrar dene.', locked: true });
      if (socket.data.checkingPassword) return callback({ error: 'Parola doğrulanıyor.' });
      socket.data.checkingPassword = true;
      try {
        const actual = await derive(password, room.password.salt, 32);
        if (!timingSafeEqual(actual, Buffer.from(room.password.hash, 'hex'))) {
          passwordFailures.hit(attempt);
          return callback({ error: 'Oda parolası yanlış.', locked: true });
        }
      } catch { return callback({ error: 'Parola kontrol edilemedi. Tekrar dene.' }); }
      finally { socket.data.checkingPassword = false; }
    }
    if (findRoom(room.code) !== room) return callback({ error: 'Bu odanın süresi dolmuş.' });
    const updatedError = joinError(room, socket);
    if (updatedError) return callback({ error: updatedError });
    enter(socket, room, name, callback);
  });

  socket.on('resume-room', (data, callback) => {
    if (typeof callback !== 'function') return;
    const room = findRoom(clean(data?.code, 12).toUpperCase());
    const token = data?.resume;
    const digest = typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token) ? tokenDigest(token) : null;
    const name = room?.members.get(digest);
    if (!name) return callback({ error: 'Odaya yeniden katıl.', expired: true });
    if (socket.data.expelled?.has(room.code)) return callback({ error: 'Oda sahibi seni bu odadan çıkardı.', expired: true });
    const alreadyCounted = [...room.guests.values()].some((guest) => guest.member === digest);
    if (room.guests.size >= 12 && !alreadyCounted && !room.guests.has(socket.id)) {
      return callback({ error: 'Bu oda dolu. Bir yer açılınca yeniden deneyebilirsin.' });
    }
    enter(socket, room, name, callback, token);
  });

  socket.on('mode', (mode, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    if (!room || room.host !== socket.id || !modes.has(mode)) return callback({ error: 'İzleme yöntemini oda sahibi değiştirebilir.' });
    if (mode !== room.mode) {
      room.mode = mode;
      if (mode !== 'screen') clearScreen(room);
      if (mode === 'screen') room.playback = savedPlayback(room.playback, Date.now());
      saveRoom(room);
      broadcast(room);
      updateDiscovery(room);
    }
    callback({});
  });

  socket.on('controls', (shared, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    if (!room || room.host !== socket.id || typeof shared !== 'boolean') return callback({ error: 'Oda ayarını oda sahibi değiştirebilir.' });
    room.sharedControls = shared;
    saveRoom(room);
    broadcast(room);
    callback({});
  });

  socket.on('admission', (paused, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    if (!room || room.host !== socket.id || typeof paused !== 'boolean') return callback({ error: 'Katılımı oda sahibi yönetebilir.' });
    room.admissionPaused = paused;
    saveRoom(room);
    broadcast(room);
    updateDiscovery(room);
    callback({});
  });

  socket.on('moderate', (data, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    if (!room || room.host !== socket.id) return callback({ error: 'Katılımcıları oda sahibi yönetebilir.' });
    const guest = data?.id !== socket.id && room.guests.get(data?.id);
    if (!guest) return callback({ error: 'Katılımcı artık bu odada değil.' });
    switch (data.action) {
      case 'mute-chat':
        room.muted.add(guest.member);
        break;
      case 'restore-chat':
        room.muted.delete(guest.member);
        break;
      case 'transfer':
        assignOwner(room, data.id);
        break;
      case 'remove': {
        const target = io.sockets.sockets.get(data.id);
        if (!target) return callback({ error: 'Katılımcı artık bu odada değil.' });
        target.data.expelled ??= new Set();
        target.data.expelled.add(room.code);
        target.emit('room-kicked', room.code);
        leave(target, true);
        return callback({});
      }
      default:
        return callback({ error: 'Katılımcı işlemi geçersiz.' });
    }
    saveRoom(room);
    broadcast(room);
    callback({});
  });

  socket.on('source', (value, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    if (!canControl(room, socket) || room.mode === 'screen') return callback({ error: 'Bu odada video ekleme yetkin yok veya ekran modu açık.' });
    const source = mediaSource(value);
    if (!source) return callback({ error: 'Bir YouTube, MP4, WebM veya M3U8 bağlantısı gir.' });
    activateSource(room, source);
    callback({});
  });

  socket.on('queue-add', (data, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    const guest = room?.guests.get(socket.id);
    if (!guest) return callback({ error: 'Video önermek için odaya katıl.' });
    if (room.muted.has(guest.member)) return callback({ error: 'Oda sahibi mesaj ve video önerilerini senin için duraklattı.' });
    const source = mediaSource(data?.url);
    if (!source) return callback({ error: 'Bir YouTube, MP4, WebM veya M3U8 bağlantısı gir.' });
    if (room.queue.length >= 30) return callback({ error: 'Video sırası dolu.' });
    if (room.queue.some(({ source: entry }) => entry.url === source.url && entry.position === source.position)) {
      return callback({ error: 'Bu video zaten sırada.' });
    }
    const provider = source.kind === 'youtube' ? 'YouTube' : new URL(source.url).hostname;
    const title = clean(data?.title, 100) || (source.kind === 'youtube' ? 'YouTube · ' + source.url : new URL(source.url).pathname.split('/').at(-1).slice(0, 100));
    room.queue.push({ id: randomUUID(), source, title, provider, by: guest.name });
    saveRoom(room);
    broadcast(room);
    callback({});
  });

  socket.on('queue-edit', (data, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    if (!room || room.host !== socket.id) return callback({ error: 'Video sırasını oda sahibi yönetebilir.' });
    const index = room.queue.findIndex(({ id }) => id === data?.id);
    if (index < 0) return callback({ error: 'Bu video artık sırada değil.' });
    const entry = room.queue[index];
    switch (data.action) {
      case 'next':
      case 'load':
        if (room.mode === 'screen') return callback({ error: 'Sıradaki videoyu açmak için bir video moduna geç.' });
        if (data.action === 'next' && (!room.playback?.ended || index !== 0 || data.version !== room.playback.version ||
          data.revision !== room.playback.revision)) return callback({ error: 'Oynatma veya sıra değişti. Sıradaki videoyu kontrol et.' });
        room.queue.splice(index, 1);
        activateSource(room, entry.source, entry.title, data.action === 'next');
        return callback({});
      case 'remove':
        room.queue.splice(index, 1);
        break;
      case 'up':
      case 'down': {
        const destination = index + (data.action === 'up' ? -1 : 1);
        if (destination < 0 || destination >= room.queue.length) return callback({});
        room.queue[index] = room.queue[destination];
        room.queue[destination] = entry;
        break;
      }
      default:
        return callback({ error: 'Sıra işlemi geçersiz.' });
    }
    saveRoom(room);
    broadcast(room);
    callback({});
  });

  socket.on('playback', (data) => {
    const room = rooms.get(socket.data.code);
    const playback = room?.playback;
    if (!playback || !canControl(room, socket) || room.mode === 'screen' || data?.version !== playback.version) return;
    if (!Number.isFinite(data.position) || data.position < 0) return;
    const { action, position } = data;
    const revision = playback.revision ?? 0;
    if (!action && typeof data.playing !== 'boolean') return;
    const command = action ?? (data.playing ? 'play' : 'pause');
    if (!['seek', 'play', 'pause', 'ended'].includes(command)) return;
    if (command === 'ended' && (!playback.playing || playback.live || data.revision !== revision)) return;
    if (command === 'pause' && playback.ended) return;
    const replay = command === 'play' && playback.ended;
    Object.assign(playback, {
      position: replay ? 0 : position,
      playing: command === 'play' || (command === 'seek' && playback.playing),
      ended: command === 'ended',
      revision: revision + 1,
      updated: Date.now(),
    });
    saveRoom(room);
    broadcast(room);
  });

  socket.on('chat', (value, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    const message = clean(value, 500);
    const now = Date.now();
    const guest = room?.guests.get(socket.id);
    if (!guest || !message) return callback({ error: 'Mesaj yazmak için odaya katıl.' });
    if (room.muted.has(guest.member)) return callback({ error: 'Oda sahibi mesaj ve video önerilerini senin için duraklattı.' });
    if (now - (socket.data.lastMessage ?? 0) < 350) return callback({ error: 'Biraz bekle ve mesajı tekrar gönder.' });
    socket.data.lastMessage = now;
    room.messages.push({ id: randomUUID(), key: publicKey(guest.member), name: guest.name, text: message, at: now });
    if (room.messages.length > 80) room.messages.shift();
    saveRoom(room);
    broadcast(room);
    callback({});
  });

  socket.on('av-state', (data, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    const guest = room?.guests.get(socket.id);
    if (!guest || typeof data?.mic !== 'boolean' || typeof data?.camera !== 'boolean') return callback({ error: 'Odaya yeniden katıl.' });
    const active = [...room.guests.values()].filter((member) => member !== guest && (member.mic || member.camera)).length;
    if ((data.mic || data.camera) && active >= 8) return callback({ error: 'Mikrofon veya kamera kullanımı 8 katılımcıyla sınırlı.' });
    guest.mic = data.mic;
    guest.camera = data.camera;
    broadcast(room);
    callback({});
  });

  socket.on('screen-state', (data, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    const sharing = typeof data === 'boolean' ? data : data?.sharing;
    if (!room || typeof sharing !== 'boolean') return callback({ error: 'Odaya yeniden katıl.' });
    if (sharing) {
      if (room.mode !== 'screen' || (room.screen && room.screen !== socket.id)) return callback({ error: 'Şu anda bu odada ekranını paylaşamazsın.' });
      room.screen = socket.id;
      room.screenAudio = data?.audio === true;
    } else if (room.screen === socket.id) {
      clearScreen(room);
    }
    broadcast(room);
    callback({});
  });

  socket.on('rtc', (data) => {
    const room = rooms.get(socket.data.code);
    const target = typeof data?.to === 'string' && data.to !== socket.id && room?.guests.has(data.to);
    const description = data?.description;
    const candidate = data?.candidate;
    const retry = data?.retry === true && !description && !candidate;
    if (!target || !(description || candidate || retry)) return;
    if (description && (!['offer', 'answer'].includes(description.type) || typeof description.sdp !== 'string')) return;
    if (candidate && typeof candidate.candidate !== 'string') return;
    if (retry && socket.id < data.to) return;
    io.to(data.to).emit('rtc', { room: room.code, from: socket.id, description, candidate, retry });
  });

  socket.on('reaction', (emoji) => {
    const room = rooms.get(socket.data.code);
    const now = Date.now();
    const guest = room?.guests.get(socket.id);
    if (!guest || room.muted.has(guest.member) || !reactions.has(emoji) || now - (socket.data.reactedAt ?? 0) < 450) return;
    socket.data.reactedAt = now;
    io.to(room.code).emit('reaction', { emoji, name: guest.name, key: publicKey(guest.member) });
  });

  socket.on('leave-room', (_data, callback) => {
    leave(socket, true);
    socket.emit('public-rooms', discover());
    if (typeof callback === 'function') callback({});
  });
  socket.on('disconnect', () => leave(socket));
});

const checkpoint = setInterval(() => {
  for (const [code, room] of rooms) {
    if (room.guests.size) saveRoom(room);
    else findRoom(code);
  }
}, 15_000);
checkpoint.unref();

const port = Number(process.env.PORT ?? 3000);
server.listen(port, '0.0.0.0', () => console.log('Aynı Kare → http://localhost:' + server.address().port));

let stopping = false;
function shutdown(signal) {
  if (stopping) return;
  stopping = true;
  console.log('Aynı Kare kapanıyor (' + signal + ')…');
  clearInterval(checkpoint);
  for (const room of rooms.values()) {
    if (!room.guests.size) continue;
    try { saveRoom(room); } catch { /* Keep closing even if one room cannot be saved. */ }
  }
  const force = setTimeout(() => process.exit(0), 5000);
  force.unref();
  io.close(() => {
    try { roomStore.close(); } catch { /* Already closed. */ }
    process.exit(0);
  });
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
