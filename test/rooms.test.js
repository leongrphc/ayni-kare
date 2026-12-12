import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { io } from 'socket.io-client';

async function startServer(database) {
  const child = spawn(process.execPath, ['server.js'], {
    env: { ...process.env, PORT: '0', ROOM_DB: database },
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
    const timer = setTimeout(() => { stop(); reject(new Error('Sunucu başlatılamadı. ' + errors)); }, 8000);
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
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off('room', check);
      reject(new Error('Beklenen oda durumu gelmedi.'));
    }, 4000);
    function check(room) {
      if (!predicate(room)) return;
      clearTimeout(timer);
      socket.off('room', check);
      resolve(room);
    }
    socket.on('room', check);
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
