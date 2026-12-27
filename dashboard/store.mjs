/* The dashboard's working state on Cloudflare: the edit layer (content.json) and the photo
   library, in D1. Schema: migrations/0002_state.sql.

   It was in KV until 2026-12-27. The free plan allows 1,000 KV writes and 100,000 KV reads a
   day, and the agency ran out of each on consecutive days; D1's allowance is 100,000 rows
   written and 5,000,000 read. (Both are per account and shared with the visitor counter.)

   One row per photograph and one row per listing, never one big record:
     - an upload touches only its own row, so overlapping uploads cannot lose each other
       (see "one record per photograph" in core.mjs);
     - a save writes only what it changed, so two people editing two listings at once cannot
       undo each other;
     - D1 refuses a value over 2MB, and content.json as a whole was on its way there. */
import { CONTENT_NOTE } from './core.mjs';

/* ---------- photographs ---------- */
export async function photoRecord(db, key) {
  const r = await db.prepare('SELECT rec FROM photos WHERE key = ?1').bind(key).first();
  return r ? JSON.parse(r.rec) : null;
}
export const putPhoto = (db, key, rec) =>
  db.prepare('INSERT INTO photos (key, rec) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET rec = excluded.rec')
    .bind(key, JSON.stringify(rec)).run();
export const deletePhoto = (db, key) => db.prepare('DELETE FROM photos WHERE key = ?1').bind(key).run();

/** The whole library, flattened into the shape build-pages.mjs reads. */
export async function uploadsManifest(db) {
  const { results } = await db.prepare('SELECT rec FROM photos ORDER BY key').all();
  return Object.assign({}, ...results.map((r) => JSON.parse(r.rec)));
}

/* ---------- content.json ---------- */
const SNAPSHOT = new WeakMap();   // what each loaded object looked like in the database
const id = (part, slug) => `${part}\n${slug}`;

function itemsOf(c) {
  const items = [];
  for (const l of c.added) items.push({ part: 'added', slug: l.slug, body: JSON.stringify(l) });
  for (const [slug, e] of Object.entries(c.listings)) items.push({ part: 'listings', slug, body: JSON.stringify(e) });
  for (const slug of c.removed) items.push({ part: 'removed', slug, body: 'true' });
  return items;
}

export async function loadContent(db) {
  const { results } = await db.prepare('SELECT part, slug, pos, body FROM content ORDER BY part, pos, slug').all();
  const c = { note: CONTENT_NOTE, listings: {}, removed: [], added: [] };
  for (const r of results) {
    if (r.part === 'added') c.added.push(JSON.parse(r.body));
    else if (r.part === 'listings') c.listings[r.slug] = JSON.parse(r.body);
    else if (r.part === 'removed') c.removed.push(r.slug);
  }
  SNAPSHOT.set(c, new Map(results.map((r) => [id(r.part, r.slug), r])));
  return c;
}

/** Save an object loadContent() returned: only the rows that changed, all or nothing. */
export async function saveContent(db, c) {
  const before = SNAPSHOT.get(c);
  if (!before) throw new Error('saveContent() needs the object loadContent() returned');
  let pos = Math.max(0, ...[...before.values()].map((r) => r.pos));
  const now = new Set();
  const todo = [];
  for (const { part, slug, body } of itemsOf(c)) {
    now.add(id(part, slug));
    const old = before.get(id(part, slug));
    if (old && old.body === body) continue;
    if (old) todo.push(db.prepare('UPDATE content SET body = ?3 WHERE part = ?1 AND slug = ?2').bind(part, slug, body));
    /* A new listing is a plain INSERT: if someone else took the same slug a moment ago this
       fails, where an upsert would silently replace their listing. */
    else todo.push(db.prepare(`INSERT INTO content (part, slug, pos, body) VALUES (?1, ?2, ?3, ?4)${
      part === 'added' ? '' : ' ON CONFLICT (part, slug) DO UPDATE SET body = excluded.body'}`).bind(part, slug, ++pos, body));
  }
  for (const [k, r] of before) {
    if (!now.has(k)) todo.push(db.prepare('DELETE FROM content WHERE part = ?1 AND slug = ?2').bind(r.part, r.slug));
  }
  if (todo.length) await db.batch(todo);
  return todo.length;
}
