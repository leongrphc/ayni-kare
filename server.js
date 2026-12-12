import express from 'express';
import { createServer } from 'node:http';
import { createHash, randomBytes, randomUUID, scrypt, timingSafeEqual } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { promisify } from 'node:util';
import { Server } from 'socket.io';
import { mountCatalog } from './catalog.js';
import { mountInfo } from './info.js';
import { openRoomStore } from './room-store.js';

const app = express();
const server = createServer(app);
const io = new Server(server, { maxHttpBufferSize: 16_384 });
const roomStore = openRoomStore();
const idleMinutes = Number(process.env.ROOM_IDLE_MINUTES ?? 1440);
if (!Number.isInteger(idleMinutes) || idleMinutes < 1) throw new Error('ROOM_IDLE_MINUTES pozitif bir tam sayı olmalı.');
const idleWindow = idleMinutes * 60_000;
const ownerGrace = 25_000;
const rooms = new Map(roomStore.load(Date.now()).map((room) => [room.code, {
  ...room, guests: new Map(), members: new Map(room.members), host: null, screen: null,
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
  screen: room.screen,
  guests: [...room.guests].map(([id, { name, mic, camera }]) => ({ id, name, mic, camera })),
  playback: room.playback,
  messages: room.messages,
  now: Date.now(),
});
const discover = () => [...rooms.values()]
  .filter((room) => room.access === 'public' && room.guests.size > 0)
  .slice(-50).reverse()
  .map(({ code, title, mode, guests }) => ({ code, title, mode, guests: guests.size }));
const broadcast = (room) => io.to(room.code).emit('room', view(room));
const updateDiscovery = (room) => { if (room.access === 'public') io.to('lobby').emit('public-rooms', discover()); };
const canControl = (room, socket) => room && (room.host === socket.id || room.sharedControls);

app.disable('x-powered-by');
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
app.use(express.static(fileURLToPath(new URL('./public', import.meta.url))));
app.get('/oda/:code', (_req, res) => res.set('X-Robots-Tag', 'noindex').sendFile(fileURLToPath(new URL('./public/index.html', import.meta.url))));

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
  const { code, title, mode, access, owner, password, messages, sharedControls } = room;
  const expiresAt = now + idleWindow;
  roomStore.save({
    code, title, mode, access, owner, password, messages, sharedControls,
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
  if (voluntary) room.members.delete(member);
  if (room.screen === socket.id) room.screen = null;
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
    if (stale) room.members.delete(stale);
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

io.on('connection', (socket) => {
  socket.join('lobby');
  socket.emit('public-rooms', discover());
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
      playback: demo ? { kind: 'video', url: '/demo/ayni-kare.mp4', playing: false, position: 0, updated: Date.now(), version: 1 } : null,
      screen: null, sharedControls: false,
    };
    rooms.set(code, room);
    enter(socket, room, name, callback);
  });

  socket.on('join-room', async (data, callback) => {
    if (typeof callback !== 'function') return;
    const room = findRoom(clean(data?.code, 12).toUpperCase());
    const name = clean(data?.name, 24);
    if (!room || !name) return callback({ error: 'Oda bulunamadı. Davet bağlantısını ve görünen adını kontrol et.' });
    const password = clean(data?.password, 32);
    if (room.password && !room.guests.has(socket.id)) {
      if (!password) return callback({ error: 'Bu oda için parola gerekli.', locked: true });
      if (socket.data.checkingPassword) return callback({ error: 'Parola doğrulanıyor.' });
      socket.data.checkingPassword = true;
      try {
        const actual = await derive(password, room.password.salt, 32);
        if (!timingSafeEqual(actual, Buffer.from(room.password.hash, 'hex'))) {
          return callback({ error: 'Oda parolası yanlış.', locked: true });
        }
      } catch { return callback({ error: 'Parola kontrol edilemedi. Tekrar dene.' }); }
      finally { socket.data.checkingPassword = false; }
    }
    if (findRoom(room.code) !== room) return callback({ error: 'Bu odanın süresi dolmuş.' });
    if (room.guests.size >= 12 && !room.guests.has(socket.id)) return callback({ error: 'Bu oda dolu.' });
    enter(socket, room, name, callback);
  });

  socket.on('resume-room', (data, callback) => {
    if (typeof callback !== 'function') return;
    const room = findRoom(clean(data?.code, 12).toUpperCase());
    const token = data?.resume;
    const digest = typeof token === 'string' && /^[A-Za-z0-9_-]{43}$/.test(token) ? tokenDigest(token) : null;
    const name = room?.members.get(digest);
    if (!name) return callback({ error: 'Odaya yeniden katıl.', expired: true });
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
      if (mode !== 'screen') room.screen = null;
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

  socket.on('source', (value, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    if (!canControl(room, socket) || room.mode === 'screen') return callback({ error: 'Bu odada video ekleme yetkin yok veya ekran modu açık.' });
    const source = mediaSource(value);
    if (!source) return callback({ error: 'Bir YouTube, MP4, WebM veya M3U8 bağlantısı gir.' });
    if ((room.mode === 'link' && source.kind === 'youtube') || (room.mode === 'youtube' && source.kind !== 'youtube')) {
      room.mode = source.kind === 'youtube' ? 'youtube' : 'link';
      room.screen = null;
      updateDiscovery(room);
    }
    room.playback = { position: 0, ...source, playing: false, updated: Date.now(), version: (room.playback?.version ?? 0) + 1 };
    saveRoom(room);
    broadcast(room);
    callback({});
  });

  socket.on('playback', (data) => {
    const room = rooms.get(socket.data.code);
    if (!room?.playback || !canControl(room, socket) || room.mode === 'screen' || data?.version !== room.playback.version) return;
    if (!Number.isFinite(data.position) || data.position < 0 || typeof data.playing !== 'boolean') return;
    Object.assign(room.playback, { position: data.position, playing: data.playing, updated: Date.now() });
    saveRoom(room);
    broadcast(room);
  });

  socket.on('chat', (value, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    const message = clean(value, 500);
    const now = Date.now();
    if (!room || !message) return callback({ error: 'Mesaj yazmak için odaya katıl.' });
    if (now - (socket.data.lastMessage ?? 0) < 350) return callback({ error: 'Biraz bekle ve mesajı tekrar gönder.' });
    socket.data.lastMessage = now;
    room.messages.push({ id: randomUUID(), name: room.guests.get(socket.id).name, text: message, at: now });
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

  socket.on('screen-state', (sharing, callback) => {
    if (typeof callback !== 'function') return;
    const room = rooms.get(socket.data.code);
    if (!room || typeof sharing !== 'boolean') return callback({ error: 'Odaya yeniden katıl.' });
    if (sharing) {
      if (room.mode !== 'screen' || (room.screen && room.screen !== socket.id)) return callback({ error: 'Şu anda bu odada ekranını paylaşamazsın.' });
      room.screen = socket.id;
    } else if (room.screen === socket.id) {
      room.screen = null;
    }
    broadcast(room);
    callback({});
  });

  socket.on('rtc', (data) => {
    const room = rooms.get(socket.data.code);
    const target = typeof data?.to === 'string' && data.to !== socket.id && room?.guests.has(data.to);
    const description = data?.description;
    const candidate = data?.candidate;
    if (!target || !(description || candidate)) return;
    if (description && (!['offer', 'answer'].includes(description.type) || typeof description.sdp !== 'string')) return;
    if (candidate && typeof candidate.candidate !== 'string') return;
    io.to(data.to).emit('rtc', { from: socket.id, description, candidate });
  });

  socket.on('reaction', (emoji) => {
    const room = rooms.get(socket.data.code);
    const now = Date.now();
    if (!room || !reactions.has(emoji) || now - (socket.data.reactedAt ?? 0) < 450) return;
    socket.data.reactedAt = now;
    io.to(room.code).emit('reaction', emoji);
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

function shutdown() {
  clearInterval(checkpoint);
  io.close(() => roomStore.close());
}
process.once('SIGINT', shutdown);
process.once('SIGTERM', shutdown);
