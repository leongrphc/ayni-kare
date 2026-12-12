import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { io } from 'socket.io-client';

async function startServer(database, env = {}) {
  const child = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', ROOM_DB: database, ...env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let errors = '';
  child.stderr.on('data', (chunk) => { errors += chunk; });
  const stop = async () => {
    if (child.exitCode !== null || child.signalCode) return;
    const exited = once(child, 'exit');
    child.kill();
    await exited;
  };
  const origin = await new Promise((resolve, reject) => {
    let output = '';
    const timer = setTimeout(() => { stop(); reject(new Error('Sunucu başlatılamadı. ' + errors)); }, 15_000);
    child.once('error', (error) => { clearTimeout(timer); reject(error); });
    child.once('exit', () => { clearTimeout(timer); reject(new Error('Sunucu durdu. ' + errors)); });
    child.stdout.on('data', (chunk) => {
      output += chunk;
      const port = output.match(/localhost:(\d+)/)?.[1];
      if (port) { clearTimeout(timer); resolve('http://127.0.0.1:' + port); }
    });
  });
  return { origin, stop };
}

async function connect(t, origin) {
  const socket = io(origin, { autoConnect: false, reconnection: false, forceNew: true });
  t.after(() => socket.disconnect());
  const ready = new Promise((resolve, reject) => {
    socket.once('connect', resolve);
    socket.once('connect_error', reject);
  });
  socket.connect();
  await ready;
  return socket;
}

const request = (socket, event, data) => socket.timeout(5000).emitWithAck(event, data);

function roomUpdate(socket, predicate) {
  return waitUpdate(socket, 'room', predicate);
}

function waitUpdate(socket, event, predicate) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, check);
      reject(new Error('Beklenen olay gelmedi: ' + event));
    }, 4000);
    function check(room) {
      if (!predicate(room)) return;
      clearTimeout(timer);
      socket.off(event, check);
      resolve(room);
    }
    socket.on(event, check);
  });
}

test('oda parolası, oda sahipliği ve geri katılım', async (t) => {
  const server = await startServer(':memory:');
  t.after(server.stop);
  const owner = await connect(t, server.origin);
  const guest = await connect(t, server.origin);
  const created = await request(owner, 'create-room', { title: 'Film gecesi', name: 'Ada', password: 'doğru parola' });
  const { code } = created.room;
  assert.equal(created.room.host, owner.id);
  assert.equal(created.room.locked, true);
  assert(!JSON.stringify(created.room).includes(created.resume));

  assert.equal((await request(guest, 'join-room', { code, name: 'Ece', password: 'yanlış' })).locked, true);
  const joined = await request(guest, 'join-room', { code, name: 'Ece', password: 'doğru parola' });
  assert.equal(joined.room.guests.length, 2);
  assert.notEqual(joined.resume, created.resume);
  assert((await request(guest, 'source', 'https://example.org/film.mp4')).error);

  const hostDisconnected = roomUpdate(guest, (room) => room.host === null);
  owner.disconnect();
  await hostDisconnected;
  const returning = await connect(t, server.origin);
  const resumed = await request(returning, 'resume-room', { code, resume: created.resume });
  assert.equal(resumed.room.host, returning.id);
  assert.equal(resumed.room.guests.length, 2);

  const transferred = roomUpdate(guest, (room) => room.host === guest.id);
  await request(returning, 'leave-room', null);
  assert.equal((await transferred).guests.length, 1);
  assert.equal((await request(returning, 'resume-room', { code, resume: created.resume })).expired, true);
});

test('oda, sohbet ve oynatma noktası yeniden başlatmadan sonra korunur', async (t) => {
  const folder = await mkdtemp(join(tmpdir(), 'ayni-kare-rooms-'));
  const database = join(folder, 'test.sqlite');
  let server;
  t.after(async () => {
    await server?.stop();
    await rm(folder, { recursive: true, force: true });
  });
  server = await startServer(database);
  const owner = await connect(t, server.origin);
  const created = await request(owner, 'create-room', { title: 'Demo', name: 'Ada', demo: true });
  assert.equal(created.room.playback.url, '/demo/ayni-kare.mp4');
  assert.equal(created.room.mode, 'link');
  const { code, playback } = created.room;
  const playing = roomUpdate(owner, (room) => room.playback.playing);
  owner.emit('playback', { version: playback.version, playing: true, position: 6 });
  await playing;
  await request(owner, 'chat', 'Buradan devam edelim.');
  await request(owner, 'controls', true);
  const guest = await connect(t, server.origin);
  const joined = await request(guest, 'join-room', { code, name: 'Deniz' });
  await request(guest, 'queue-add', { url: 'https://youtu.be/aqz-KE-bpKQ?t=15', title: 'Big Buck Bunny' });
  await request(owner, 'moderate', { id: guest.id, action: 'mute-chat' });
  await request(owner, 'admission', true);
  await server.stop();

  server = await startServer(database);
  const returning = await connect(t, server.origin);
  const resumed = await request(returning, 'resume-room', { code, resume: created.resume });
  assert.equal(resumed.room.host, returning.id);
  assert.equal(resumed.room.playback.playing, false);
  assert(resumed.room.playback.position >= 6 && resumed.room.playback.position < 7);
  assert.equal(resumed.room.messages[0].text, 'Buradan devam edelim.');
  assert.equal(resumed.room.sharedControls, true);
  assert.equal(resumed.room.screen, null);
  assert.equal(resumed.room.queue[0].title, 'Big Buck Bunny');
  assert.equal(resumed.room.admissionPaused, true);
  const returningGuest = await connect(t, server.origin);
  const resumedGuest = await request(returningGuest, 'resume-room', { code, resume: joined.resume });
  assert.equal(resumedGuest.room.guests.find(({ id }) => id === returningGuest.id).chatMuted, true);
});

test('video sırası önerileri, yeniden sıralama ve oynatıcıya alma', async (t) => {
  const server = await startServer(':memory:');
  t.after(server.stop);
  const owner = await connect(t, server.origin);
  const guest = await connect(t, server.origin);
  const outsider = await connect(t, server.origin);
  const created = await request(owner, 'create-room', { title: 'Oda', name: 'Ada', demo: true });
  const { code } = created.room;
  await request(guest, 'join-room', { code, name: 'Deniz' });
  const movie = { url: 'https://youtu.be/aqz-KE-bpKQ?t=15', title: 'Birinci' };
  assert((await request(outsider, 'queue-add', movie)).error);
  assert((await request(guest, 'queue-add', { url: 'https://example.org/not-a-video' })).error);

  const firstQueued = roomUpdate(owner, (room) => room.queue.length === 1);
  assert.deepEqual(await request(guest, 'queue-add', movie), {});
  const first = await firstQueued;
  assert.equal(first.playback.url, '/demo/ayni-kare.mp4');
  assert.equal(first.queue[0].by, 'Deniz');
  assert((await request(guest, 'queue-add', movie)).error);
  assert((await request(guest, 'queue-edit', { id: first.queue[0].id, action: 'load' })).error);

  const secondQueued = roomUpdate(owner, (room) => room.queue.length === 2);
  await request(guest, 'queue-add', { url: 'https://example.org/example.webm', title: 'İkinci' });
  const second = await secondQueued;
  const reordered = roomUpdate(guest, (room) => room.queue[0]?.title === 'İkinci');
  await request(owner, 'queue-edit', { id: second.queue[1].id, action: 'up' });
  assert.equal((await reordered).queue[1].title, 'Birinci');
  await request(owner, 'mode', 'screen');
  assert((await request(owner, 'queue-edit', { id: first.queue[0].id, action: 'load' })).error);
  await request(owner, 'mode', 'film');
  const loaded = roomUpdate(guest, (room) => room.playback?.title === 'Birinci');
  await request(owner, 'queue-edit', { id: first.queue[0].id, action: 'load' });
  const final = await loaded;
  assert.equal(final.mode, 'film');
  assert.equal(final.playback.position, 15);
  assert.equal(final.playback.playing, false);
  assert.deepEqual(final.queue.map(({ title }) => title), ['İkinci']);
});

test('oda sahibinin katılımcı ve giriş izinleri sunucuda uygulanır', async (t) => {
  const server = await startServer(':memory:');
  t.after(server.stop);
  const owner = await connect(t, server.origin);
  const guest = await connect(t, server.origin);
  const newcomer = await connect(t, server.origin);
  const visible = waitUpdate(newcomer, 'public-rooms', (rooms) => rooms.some(({ title }) => title === 'Açık oda'));
  const { room: { code } } = await request(owner, 'create-room', { title: 'Açık oda', name: 'Ada', access: 'public' });
  await visible;
  const joined = await request(guest, 'join-room', { code, name: 'Deniz' });
  assert((await request(guest, 'moderate', { id: owner.id, action: 'remove' })).error);
  assert((await request(guest, 'admission', true)).error);

  const hidden = waitUpdate(newcomer, 'public-rooms', (rooms) => !rooms.some((room) => room.code === code));
  await request(owner, 'admission', true);
  await hidden;
  assert.match((await request(newcomer, 'join-room', { code, name: 'Ece' })).error, /kabul etmiyor/);
  await request(owner, 'moderate', { id: guest.id, action: 'mute-chat' });
  assert((await request(guest, 'chat', 'Mesaj')).error);
  assert((await request(guest, 'queue-add', { url: 'https://example.org/video.mp4' })).error);

  await request(owner, 'admission', false);
  await request(newcomer, 'join-room', { code, name: 'Ece' });
  await request(owner, 'moderate', { id: guest.id, action: 'restore-chat' });
  assert.deepEqual(await request(guest, 'chat', 'Yazabilirim.'), {});
  await request(owner, 'moderate', { id: newcomer.id, action: 'transfer' });
  assert((await request(owner, 'admission', true)).error);
  const kicked = waitUpdate(guest, 'room-kicked', (value) => value === code);
  assert.deepEqual(await request(newcomer, 'moderate', { id: guest.id, action: 'remove' }), {});
  await kicked;
  assert((await request(guest, 'join-room', { code, name: 'Deniz' })).error);
  const returning = await connect(t, server.origin);
  assert.equal((await request(returning, 'resume-room', { code, resume: joined.resume })).expired, true);
});

test('video sonu güncel oynatmaya bağlıdır ve sıradaki videoyu oda sahibi başlatır', async (t) => {
  const server = await startServer(':memory:');
  t.after(server.stop);
  const owner = await connect(t, server.origin);
  const guest = await connect(t, server.origin);
  const { room } = await request(owner, 'create-room', { title: 'İzleme odası', name: 'Ada', demo: true });
  await request(guest, 'join-room', { code: room.code, name: 'Deniz' });
  const clock = await owner.timeout(5000).emitWithAck('room-clock');
  assert(Math.abs(Date.now() - clock) < 1000);

  const queued = roomUpdate(guest, (next) => next.queue.length === 1);
  await request(guest, 'queue-add', { url: 'https://example.org/siradaki.mp4', title: 'Sıradaki' });
  const [entry] = (await queued).queue;
  const { version } = room.playback;
  assert((await request(owner, 'queue-edit', { action: 'next', id: entry.id, version, revision: 0 })).error);

  const started = roomUpdate(guest, ({ playback }) => playback.playing);
  owner.emit('playback', { action: 'play', version, position: 15 });
  const initial = (await started).playback;
  const sought = roomUpdate(guest, ({ playback }) => playback.revision > initial.revision);
  owner.emit('playback', { action: 'seek', version, position: 17.5 });
  const current = (await sought).playback;
  assert(current.playing);

  const resent = roomUpdate(guest, ({ admissionPaused }) => admissionPaused);
  owner.emit('playback', { action: 'ended', version, revision: initial.revision, position: 18 });
  await request(owner, 'admission', true);
  assert.equal((await resent).playback.ended, false);

  const ended = roomUpdate(guest, ({ playback }) => playback.ended);
  owner.emit('playback', { action: 'ended', version, revision: current.revision, position: 18 });
  const finished = (await ended).playback;
  assert.equal(finished.playing, false);
  assert.equal(finished.position, 18);
  assert((await request(guest, 'queue-edit', { action: 'next', id: entry.id, version, revision: finished.revision })).error);

  const replayed = roomUpdate(guest, ({ playback }) => playback.playing && playback.position === 0);
  owner.emit('playback', { action: 'play', version, position: 18 });
  const replay = (await replayed).playback;
  assert.equal(replay.ended, false);
  const endedAgain = roomUpdate(guest, ({ playback }) => playback.ended);
  owner.emit('playback', { action: 'ended', version, revision: replay.revision, position: 18 });
  const final = (await endedAgain).playback;
  assert((await request(owner, 'queue-edit', { action: 'next', id: entry.id, version, revision: finished.revision })).error);
  const advanced = roomUpdate(guest, ({ playback }) => playback.version > version);
  assert.deepEqual(await request(owner, 'queue-edit', { action: 'next', id: entry.id, version, revision: final.revision }), {});
  const next = await advanced;
  assert.equal(next.playback.title, 'Sıradaki');
  assert.equal(next.playback.playing, true);
  assert.equal(next.playback.ended, false);
  assert.deepEqual(next.queue, []);
});

test('ekran yayınının ses durumu ve sinyalleşme aynı odadaki izleyiciye iletilir', async (t) => {
  const server = await startServer(':memory:');
  t.after(server.stop);
  const presenter = await connect(t, server.origin);
  const viewer = await connect(t, server.origin);
  const { room: { code } } = await request(presenter, 'create-room', { title: 'Yayın', name: 'Ada', mode: 'screen' });
  assert.deepEqual(await request(presenter, 'screen-state', { sharing: true, audio: true }), {});
  const { room } = await request(viewer, 'join-room', { code, name: 'Deniz' });
  assert.equal(room.screen, presenter.id);
  assert.equal(room.screenAudio, true);
  assert((await request(viewer, 'screen-state', { sharing: true, audio: false })).error);

  const [initiator, responder] = [presenter, viewer].sort((a, b) => a.id < b.id ? -1 : 1);
  const forwarded = waitUpdate(initiator, 'rtc', (signal) => signal.retry);
  responder.emit('rtc', { to: initiator.id, retry: true });
  assert.deepEqual(await forwarded, { from: responder.id, retry: true, room: code });

  const audioRemoved = roomUpdate(viewer, (next) => next.screen === presenter.id && !next.screenAudio);
  await request(presenter, 'screen-state', { sharing: true, audio: false });
  await audioRemoved;
  const stopped = roomUpdate(viewer, (next) => !next.screen);
  presenter.disconnect();
  assert.equal((await stopped).screenAudio, false);
});

test('sağlık uç noktası ve kamuya açık site rotaları yanıt verir', async (t) => {
  const server = await startServer(':memory:');
  t.after(server.stop);
  const health = await fetch(server.origin + '/healthz');
  assert.deepEqual(await health.json(), { status: 'ok' });
  const sitemap = await (await fetch(server.origin + '/sitemap.xml')).text();
  const pages = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/g)].map((match) => match[1]);
  assert.equal(pages.length, 25);
  const responses = await Promise.all(pages.map((url) => fetch(url)));
  assert(responses.every(({ ok }) => ok));
  const movie = await fetch(server.origin + '/demo/ayni-kare.mp4', { headers: { Range: 'bytes=0-127' } });
  assert.equal(movie.status, 206);
  assert.equal((await movie.arrayBuffer()).byteLength, 128);
});

test('güvenlik başlıkları, 404 sayfası, robots ve katılımcı anahtarları', async (t) => {
  const server = await startServer(':memory:');
  t.after(server.stop);
  const home = await fetch(server.origin + '/');
  assert.match(home.headers.get('content-security-policy'), /frame-src https:\/\/www\.youtube\.com/);
  assert.equal(home.headers.get('x-content-type-options'), 'nosniff');
  const missing = await fetch(server.origin + '/olmayan-sayfa');
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /Bu sayfa bulunamadı/);
  assert.equal((await fetch(server.origin + '/api/olmayan')).status, 404);
  assert.match(await (await fetch(server.origin + '/robots.txt')).text(), /Disallow: \/oda\//);

  const owner = await connect(t, server.origin);
  const guest = await connect(t, server.origin);
  const { room } = await request(owner, 'create-room', { title: 'Anahtar', name: 'Ada' });
  const joined = await request(guest, 'join-room', { code: room.code, name: 'Ada' });
  const [first, second] = joined.room.guests;
  assert.match(first.key, /^[\w-]{12}$/);
  assert.notEqual(first.key, second.key);
  assert(!JSON.stringify(joined.room).includes(joined.resume));

  const chatted = roomUpdate(owner, (next) => next.messages.length === 1);
  await request(guest, 'chat', 'Merhaba');
  assert.equal((await chatted).messages[0].key, second.key);
  const reacted = waitUpdate(owner, 'reaction', () => true);
  guest.emit('reaction', '🔥');
  assert.deepEqual(await reacted, { emoji: '🔥', name: 'Ada', key: second.key });
});

test('aynı adresten art arda oda açma sınırlanır', async (t) => {
  const server = await startServer(':memory:', { ROOM_CREATE_LIMIT: '2' });
  t.after(server.stop);
  const socket = await connect(t, server.origin);
  assert(!(await request(socket, 'create-room', { title: 'Bir', name: 'Ada' })).error);
  assert(!(await request(socket, 'create-room', { title: 'İki', name: 'Ada' })).error);
  assert.match((await request(socket, 'create-room', { title: 'Üç', name: 'Ada' })).error, /çok fazla oda/);
});
