import { DurableObject } from 'cloudflare:workers';
import layout from './public/layout.json';
import programme from './guest-programme.json';

const capacities = new Map(layout.tables.map(table => [table.id, table.capacity]));
const onlineKeyFingerprint = '127cf3c79e023e84adae702f2a7df0e76386b98f79e5d45bba10889dd819ce38';

export default {
  fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname.startsWith('/api/')) {
      return env.RECEPTION.getByName('wedding').fetch(request);
    }
    if (/^\/(admin|organiser)\/?$/.test(url.pathname)) url.pathname = '/';
    // Also serve the library for visitors with the previous walkthrough cached.
    if (url.pathname.startsWith('/vendor/')) url.pathname = url.pathname.replace('/vendor/', '/lib/');
    return env.ASSETS.fetch(new Request(url, request));
  }
};

function reply(body, status = 200, cookie) {
  const headers = new Headers({ 'Cache-Control': 'no-store' });
  if (cookie) headers.set('Set-Cookie', cookie + '; Path=/; HttpOnly; Secure; SameSite=Strict');
  return Response.json(body, { status, headers });
}

function error(message, status = 400) {
  return reply({ error: message }, status);
}

function hex(bytes) {
  return Array.from(bytes, n => n.toString(16).padStart(2, '0')).join('');
}

async function digest(value) {
  const bytes = new TextEncoder().encode(value);
  return hex(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)));
}

function validText(value, max) {
  return typeof value === 'string' && value.length <= max;
}

export class Reception extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.sql = ctx.storage.sql;
    this.sql.exec(`
      CREATE TABLE IF NOT EXISTS guests (
        id INTEGER PRIMARY KEY, name TEXT NOT NULL, invite TEXT UNIQUE NOT NULL,
        table_id TEXT, seat INTEGER, rev INTEGER NOT NULL DEFAULT 1, UNIQUE(table_id, seat)
      );
      CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, expires INTEGER);
      CREATE TABLE IF NOT EXISTS attempts (ip TEXT, at INTEGER);
      CREATE TABLE IF NOT EXISTS programme (
        id INTEGER PRIMARY KEY, items TEXT, published INTEGER, rev INTEGER DEFAULT 1
      );
    `);
    this.sql.exec('INSERT OR IGNORE INTO programme(id, items, published) VALUES(1, ?, 1)', JSON.stringify(programme));
  }

  schedule(privateView = false) {
    const row = this.sql.exec('SELECT * FROM programme WHERE id=1').one();
    const result = { items: privateView || row.published ? JSON.parse(row.items) : [], published: !!row.published };
    if (privateView) result.rev = row.rev;
    return result;
  }

  async fetch(request) {
    const url = new URL(request.url);
    const route = request.method + ' ' + url.pathname;
    if (route === 'GET /api/programme') return reply(this.schedule());
    let data;
    if (request.method === 'POST') {
      if (request.headers.get('X-MK-Request') !== '1' || request.headers.get('Origin') !== url.origin) {
        return error('Open the guide on this site to make changes.', 403);
      }
      if (Number(request.headers.get('Content-Length')) > 65536) return error('Request too large.', 413);
      try {
        data = await request.json();
      } catch {
        return error('Invalid request.');
      }
      if (!data || typeof data !== 'object' || Array.isArray(data)) return error('Invalid request.');
    }
    if (route === 'POST /api/invitation') {
      if (!validText(data.code, 64)) return error('Invalid invitation code.');
      const rows = this.sql.exec('SELECT name, table_id, seat FROM guests WHERE invite=?', data.code.trim().toUpperCase());
      const guest = rows.toArray()[0];
      return guest ? reply(guest) : error('That invitation code was not found.', 404);
    }
    if (route === 'POST /api/login') {
      return this.login(data.key, url.hostname, request.headers.get('CF-Connecting-IP') || 'local');
    }
    const session = request.headers.get('Cookie')?.match(/(?:^|;\s*)mk_session=([0-9a-f]{64})(?:;|$)/);
    if (!session) return error('Sign in with the organiser key.', 401);
    const token = await digest(session[1]);
    if (!this.sql.exec('SELECT 1 FROM sessions WHERE token=? AND expires>?', token, Date.now()).toArray().length) {
      return error('Sign in with the organiser key.', 401);
    }
    if (route === 'POST /api/logout') {
      this.sql.exec('DELETE FROM sessions WHERE token=?', token);
      return reply({ ok: true }, 200, 'mk_session=; Max-Age=0');
    }
    if (route === 'GET /api/desk') {
      const guests = this.sql.exec('SELECT * FROM guests ORDER BY name COLLATE NOCASE, id').toArray();
      return reply({ guests, programme: this.schedule(true) });
    }
    if (route === 'POST /api/guest') return this.saveGuest(data);
    if (route === 'POST /api/programme') return this.saveProgramme(data);
    return error('Page not found.', 404);
  }

  async login(key, hostname, ip) {
    if (!validText(key, 200) || !key) return error('Enter the organiser key.');
    const expected = this.env.MK_ORGANISER_KEY
      ? await digest(this.env.MK_ORGANISER_KEY)
      : hostname === 'wedding.aliasbenard.workers.dev' ? onlineKeyFingerprint : null;
    const supplied = await digest(key);
    const now = Date.now();
    this.sql.exec('DELETE FROM attempts WHERE at<?', now - 600000);
    if (this.sql.exec('SELECT count(*) AS total FROM attempts WHERE ip=?', ip).one().total >= 10) {
      return error('Too many attempts. Try again in ten minutes.', 429);
    }
    if (!expected || supplied !== expected) {
      this.sql.exec('INSERT INTO attempts VALUES(?, ?)', ip, now);
      return error('The organiser key is incorrect.', 401);
    }
    const raw = hex(crypto.getRandomValues(new Uint8Array(32)));
    const token = await digest(raw);
    this.sql.exec('DELETE FROM attempts WHERE ip=?', ip);
    this.sql.exec('DELETE FROM sessions WHERE expires<=?', now);
    this.sql.exec('INSERT INTO sessions VALUES(?, ?)', token, now + 28800000);
    return reply({ ok: true }, 200, 'mk_session=' + raw + '; Max-Age=28800');
  }

  saveGuest({ id, name, table_id: table, seat, rev }) {
    if (!validText(name, 120) || !name.trim()) return error('Enter the guest name.');
    if (id != null && (!Number.isInteger(id) || !Number.isInteger(rev))) return error('Invalid guest.');
    if (table !== null || seat !== null) {
      if (!capacities.has(table) || !Number.isInteger(seat) || seat < 1 || seat > capacities.get(table)) {
        return error('Choose a valid table and chair.');
      }
      const taken = this.sql.exec('SELECT id FROM guests WHERE table_id=? AND seat=?', table, seat).toArray()[0];
      if (taken && taken.id !== id) return error('That seat is already assigned. Choose another seat.', 409);
    }
    if (id == null) {
      const code = hex(crypto.getRandomValues(new Uint8Array(8))).toUpperCase();
      return reply(this.sql.exec('INSERT INTO guests(name, invite, table_id, seat) VALUES(?,?,?,?) RETURNING *',
        name.trim(), code, table, seat).one());
    }
    const updated = this.sql.exec('UPDATE guests SET name=?, table_id=?, seat=?, rev=rev+1 WHERE id=? AND rev=? RETURNING *',
      name.trim(), table, seat, id, rev).toArray()[0];
    return updated ? reply(updated) : error('This guest changed. Refresh and try again.', 409);
  }

  saveProgramme({ items, published, rev }) {
    if (!Array.isArray(items) || items.length > 100 || typeof published !== 'boolean' || !Number.isInteger(rev)) {
      return error('Invalid programme.');
    }
    if (published && !items.length) return error('Add an item before publishing.');
    const clean = [];
    for (const item of items) {
      if (!item || !validText(item.title, 100) || !item.title.trim() || !validText(item.place, 100)
          || !validText(item.time, 5) || (item.time && !/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(item.time))) {
        return error('Check the programme title, place and time.');
      }
      clean.push({ time: item.time, title: item.title.trim(), place: item.place.trim() });
    }
    const result = this.sql.exec('UPDATE programme SET items=?, published=?, rev=rev+1 WHERE id=1 AND rev=?',
      JSON.stringify(clean), Number(published), rev);
    if (!result.rowsWritten) return error('The programme changed. Refresh before saving.', 409);
    return reply(this.schedule(true));
  }
}
