import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

export function openRoomStore(location = process.env.ROOM_DB || 'data/rooms.sqlite') {
  if (location !== ':memory:') {
    location = resolve(location);
    mkdirSync(dirname(location), { recursive: true, mode: 0o700 });
  }

  const database = new DatabaseSync(location);
  database.exec(
    'PRAGMA journal_mode = WAL;' +
    'CREATE TABLE IF NOT EXISTS rooms (' +
    'code TEXT PRIMARY KEY, expires_at INTEGER NOT NULL, state TEXT NOT NULL) STRICT;',
  );
  const snapshot = database.prepare(
    'INSERT INTO rooms (code, expires_at, state) VALUES (?, ?, ?) ' +
    'ON CONFLICT(code) DO UPDATE SET expires_at = excluded.expires_at, state = excluded.state',
  );
  const purge = database.prepare('DELETE FROM rooms WHERE expires_at <= ?');
  const fetch = database.prepare('SELECT state, expires_at FROM rooms');
  const remove = database.prepare('DELETE FROM rooms WHERE code = ?');
  const ping = database.prepare('SELECT 1');

  return {
    load(now) {
      purge.run(now);
      return fetch.all().map(({ state, expires_at }) => ({ ...JSON.parse(state), expiresAt: expires_at }));
    },
    save(state, expiresAt) {
      snapshot.run(state.code, expiresAt, JSON.stringify(state));
    },
    remove(code) { remove.run(code); },
    ready() { ping.get(); },
    close() { database.close(); },
  };
}
