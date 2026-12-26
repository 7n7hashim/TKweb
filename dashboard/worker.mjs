/* ============================================================================================
   THE DASHBOARD ON CLOUDFLARE — the same interface and the same rules as dashboard/server.mjs,
   with the three Node-specific parts replaced:

     resize    sharp (a native binary, which will not run in a Worker)  →  the Images binding
     state     files on disk                                            →  KV + R2
     publish   spawning the generator                                   →  a commit to GitHub,
                                                                           which the host builds

   Everything else — the API, the session rules, the listing factory, the field whitelist — is
   imported from dashboard/core.mjs, so it cannot drift from the local server.

   Bindings and secrets are listed in dashboard/README.md and wrangler.toml.
   ============================================================================================ */
import { recordHit, readStats } from './stats.mjs';
import {
  SHAPES, LOCATION_KEYS, TYPES, EDITABLE, OWNED_BY_APPLY, CONTENT_NOTE, editorFields, overrideFields, applyEdit,
  slugify, photoKey, freeKey, buildListing, signSession, verifySession, sameSecret,
  PHOTO_PREFIX, photoRecords, stableJson, newestFirst, byPosition } from './core.mjs';

const CONTENT_KEY = 'content.json';
// The old single-record manifest. Nothing writes it any more — migrateManifest() reads it once
// to split it into one record per photograph, then deletes it. Keep the name until the live KV
// no longer has it; after that it can go.
const MANIFEST_KEY = 'uploads-manifest.json';
const MAX_UPLOAD = 25 * 1024 * 1024;

const json = (v, status = 200, headers = {}) =>
  new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

/* ---------- state lives in KV between publishes ---------- */
const getJson = async (env, key, fallback) => {
  const v = await env.STATE.get(key, 'json');
  return v ?? fallback;
};
const putJson = (env, key, v) => env.STATE.put(key, JSON.stringify(v));

/* ---------- the uploads manifest, one KV record per photograph ----------
   Why it is not one record: see PHOTO_PREFIX in core.mjs. In short, an upload reads the
   manifest, spends seconds resizing, then writes it back — so two overlapping uploads lose one
   of them, which is how the site came to name eight photographs against a manifest of five.
   An upload now writes only its own record, which nothing else touches, and the flat manifest
   the generator reads is assembled on demand. */
const photoRecord = (env, key) => env.STATE.get(PHOTO_PREFIX + key, 'json');
/* Each photograph's record is ALSO stored as the key's metadata (2026-12-26), so the whole
   library comes back from list() alone — one list operation per 1,000 photographs and no reads.
   The free plan allows 100,000 KV reads a day and bulk reads are billed per key, so reading
   ~600 records on every listings view ran the client out mid-afternoon ("KV get() limit
   exceeded for the day"). Metadata is capped at 1,024 bytes; records are ~540 (max 706), and
   one that will not fit is stored without it and read the old way. */
const META_MAX = 1000;
const putPhoto = (env, key, rec) => {
  const text = JSON.stringify(rec);
  return env.STATE.put(PHOTO_PREFIX + key, text, text.length <= META_MAX ? { metadata: rec } : {});
};

/* Moves the old single record into one per photograph, once. Safe to run again (it is a no-op
   the moment the old record is gone) and safe to run twice at the same time, because both runs
   write byte-identical records before either deletes the original. */
async function migrateManifest(env) {
  const old = await env.STATE.get(MANIFEST_KEY, 'json');
  if (!old) return;
  const recs = photoRecords(old);
  for (const [key, rec] of Object.entries(recs)) await putPhoto(env, key, rec);
  await env.STATE.delete(MANIFEST_KEY);
}

/* The whole library, flattened back into the shape build-pages.mjs reads: one list call per
   1,000 photographs, the records riding along as metadata. */
async function uploadsManifest(env) {
  await migrateManifest(env);
  const recs = [];
  const bare = [];
  let cursor;
  for (;;) {
    const page = await env.STATE.list({ prefix: PHOTO_PREFIX, cursor });
    for (const k of page.keys) (k.metadata && typeof k.metadata === 'object' ? recs.push(k.metadata) : bare.push(k.name));
    if (page.list_complete) break;
    cursor = page.cursor;
  }
  /* Records written before metadata existed (or too big for it): read 100 at a time, and give
     up to 100 of them their metadata per call, so they stop costing reads. The free plan allows
     1,000 writes a day, so this is spread over a few calls, and a refused write is ignored:
     the record is still read, it just stays "bare" until a later call upgrades it. */
  let upgrades = 100;
  for (let i = 0; i < bare.length; i += 100) {
    const chunk = bare.slice(i, i + 100);
    const got = await env.STATE.get(chunk, 'json');
    for (const n of chunk) {
      const rec = got.get(n);
      if (!rec) continue;
      recs.push(rec);
      if (upgrades > 0 && JSON.stringify(rec).length <= META_MAX) {
        upgrades--;
        try { await putPhoto(env, n.slice(PHOTO_PREFIX.length), rec); } catch (e) { upgrades = 0; console.error('metadata upgrade skipped', e.message); }
      }
    }
  }
  return Object.assign({}, ...recs);
}

const content = async (env) => {
  const c = await getJson(env, CONTENT_KEY, {});
  c.listings ||= {}; c.removed ||= []; c.added ||= [];
  c.note ||= CONTENT_NOTE;
  return c;
};

/* ---------- resize, through the Images binding ----------
   Same shapes and widths as optimize-images.mjs and the Node server, so a photo uploaded here
   is indistinguishable on the site from one uploaded locally. Each output goes to R2; the
   manifest entry carries `base`, the public URL the site will read them from, which is what
   lets the built pages point at R2 without the photographs ever being committed. */
async function ingest(env, key, bytes, contentType) {
  const base = String(env.PUBLIC_MEDIA_BASE || '').replace(/\/$/, '');
  if (!base) throw new Error('PUBLIC_MEDIA_BASE is not set, so uploaded photographs would have no address on the site.');

  // the original, kept so a photo can be re-cut later without asking the client for it again
  await env.MEDIA.put(`originals/${key}`, bytes, { httpMetadata: { contentType } });

  const probe = await env.IMAGES.info(bytes.slice(0));
  const W = probe.width, H = probe.height;
  if (!W || !H) throw new Error('that file is not an image I can read');

  // this photograph's four entries, and nothing else's — the whole point of the split
  const man = {};
  const written = [];

  for (const shape of ['cover', 'gallery', 'portrait']) {
    const { ratio, widths, suffix } = SHAPES[shape];
    const slug = key + suffix;
    const ws = widths.filter((w) => w <= Math.min(W, H * ratio)) ;
    if (!ws.length) ws.push(Math.round(Math.min(W, H * ratio)));

    for (const w of ws) {
      for (const [fmt, ext] of [['image/webp', 'webp'], ['image/avif', 'avif']]) {
        const out = await env.IMAGES.input(bytes.slice(0))
          .transform({ width: w, height: Math.round(w / ratio), fit: 'cover' })
          .output({ format: fmt, quality: fmt === 'image/avif' ? 52 : 78 });
        await env.MEDIA.put(`${slug}-${w}.${ext}`, out.image(), { httpMetadata: { contentType: fmt } });
      }
      written.push(`${slug}-${w}`);
    }
    const maxW = ws[ws.length - 1];
    man[slug] = { widths: ws, w: maxW, h: Math.round(maxW / ratio), avif: true, base };

    if (shape === 'cover') {
      const og = await env.IMAGES.input(bytes.slice(0))
        .transform({ width: 1200, height: 630, fit: 'cover' })
        .output({ format: 'image/jpeg', quality: 80 });
      await env.MEDIA.put(`${slug}-og.jpg`, og.image(), { httpMetadata: { contentType: 'image/jpeg' } });
      man[`${slug}-og`] = { file: `${slug}-og.jpg`, w: 1200, h: 630, base };
    }
  }
  await putPhoto(env, key, man);
  return { key, written, w: W, h: H };
}

async function removeUpload(env, key) {
  await migrateManifest(env);
  const man = (await photoRecord(env, key)) || {};
  const slugs = Object.keys(man);
  const doomed = [`originals/${key}`];
  for (const s of slugs) {
    if (man[s].file) { doomed.push(man[s].file); continue; }
    for (const w of man[s].widths) doomed.push(`${s}-${w}.webp`, `${s}-${w}.avif`);
  }
  // R2 deletes up to 1000 keys a call, which is far more than one photo produces
  await env.MEDIA.delete(doomed);
  await env.STATE.delete(PHOTO_PREFIX + key);
  return doomed.length;
}

/* ---------- publish: commit the state, let the host build ----------
   Only two files ever change: the edit layer and the uploads manifest. The photographs
   themselves stay in R2 and are never committed, which is the point of `base`. */
const GH = 'https://api.github.com';
const ghHeaders = (env) => ({
  authorization: `Bearer ${env.GITHUB_TOKEN}`,
  accept: 'application/vnd.github+json',
  'content-type': 'application/json',
  // GitHub wants a User-Agent; this names the software, not the user
  'user-agent': 'evolve-pearl-dashboard',
});

async function gh(env, path, init = {}) {
  const res = await fetch(`${GH}${path}`, { ...init, headers: { ...ghHeaders(env), ...(init.headers || {}) } });
  const text = await res.text();
  if (!res.ok) throw new Error(`GitHub ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : {};
}

/* IN CHUNKS. This was `btoa(String.fromCharCode(...bytes))`, which passes every byte as its
   own argument — and past ~125,000 arguments V8 throws "Maximum call stack size exceeded".
   The photo manifest crossed that line on 2026-12-23 (123,597 bytes at 02:20, over it with
   Calla Residency's eight photographs at 02:36): content.json committed, the manifest commit
   threw, and the site could not build a listing whose photographs it had never been told
   about. Every Publish after that failed the same way. 32K per call is far under any limit. */
const toB64 = (s) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (let i = 0; i < bytes.length; i += 0x8000) bin += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(bin);
};

async function commitFile(env, repo, branch, path, text, message) {
  let sha;
  try {
    const cur = await gh(env, `/repos/${repo}/contents/${encodeURIComponent(path)}?ref=${branch}`);
    sha = cur.sha;
    /* A publish that changes nothing must commit nothing. The contents API happily writes
       identical bytes and leaves an empty commit behind, which then rebuilds the site for no
       reason and buries the real edits in the log. GitHub sends the file base64 with newlines
       in it, hence the strip.
       COMPARE BASE64 TO BASE64, NEVER atob() TO THE STRING. atob() returns one character per
       BYTE, so a UTF-8 em dash comes back as three characters and never equals the one-character
       string it came from — the guard then reports "changed" for a file that is identical. This
       decoded the stored base64 and compared that to the string for a day, which is wrong for
       any file holding so much as an accent: content.json carries the client's own emoji and dashes (📍 – é ² —) and so
       committed an EMPTY commit and rebuilt the site on every single Publish, while
       manifest.json, which is pure ASCII, was correctly skipped. toB64 is what the PUT below
       sends, so this compares exactly the bytes that would be written. */
    if (cur.content && cur.content.replace(/\s/g, '') === toB64(text)) return { unchanged: true };
  } catch (e) {
    if (!/GitHub 404/.test(e.message)) throw e;   // a new file is fine; anything else is not
  }
  return gh(env, `/repos/${repo}/contents/${encodeURIComponent(path)}`, {
    method: 'PUT',
    body: JSON.stringify({ message, content: toB64(text), branch, ...(sha ? { sha } : {}) }),
  });
}

async function publish(env) {
  const repo = env.GITHUB_REPO, branch = env.GITHUB_BRANCH || 'main';
  if (!repo || !env.GITHUB_TOKEN) {
    console.error('publish blocked: GITHUB_REPO and/or GITHUB_TOKEN are not set on the Worker');
    throw new Error('Publishing is not switched on yet. Let your developer know.');
  }
  const steps = [];
  const stamp = new Date().toISOString().slice(0, 16).replace('T', ' ');

  const c = await content(env);
  const rc = await commitFile(env, repo, branch, 'scripts/content.json', stableJson(c),
    `Listings updated from the dashboard, ${stamp}`);
  steps.push({ step: 'Save the listings', ok: true,
    out: `${Object.keys(c.listings).length} edited, ${c.added.length} added, ${c.removed.length} hidden${rc.unchanged ? ' — nothing new to save' : ''}` });

  const man = await uploadsManifest(env);
  const rm = await commitFile(env, repo, branch, 'brand_assets/uploads/manifest.json', stableJson(man),
    `Photographs updated from the dashboard, ${stamp}`);
  steps.push({ step: 'Save the photographs', ok: true,
    out: `${Object.keys(man).filter((k) => !k.endsWith('-og')).length} in the library${rm.unchanged ? ' — nothing new to save' : ''}` });

  const touched = !rc.unchanged || !rm.unchanged;

  /* NOTHING IN THIS PANEL NAMES THE PLUMBING. This line used to interpolate `repo`, so every
     Publish showed the agency a GitHub owner/name that is the developer's, not theirs. The
     client has no account there and nothing to do with it; it only invites questions. Keep the
     repo, the host and the branch out of anything the dashboard renders. */
  steps.push({ step: 'Rebuild the website', ok: true, out: touched
    ? 'The website will rebuild from this update. It usually catches up within a minute.'
    : 'Nothing had changed, so the website was left as it is.' });
  return { ok: true, steps };
}

/* ---------- the listings the site was last built with ----------
   The Worker cannot import site-data.mjs: that is JavaScript in the repo, and this runs
   elsewhere. So build-pages.mjs publishes listings.json beside the site and the Worker reads
   it — always in step with what is actually deployed, which a copy taken at deploy time would
   not be. The listings the dashboard itself created come from KV and are added on top. */
async function baseListingsOf(env) {
  if (!env.SITE_URL) throw new Error('SITE_URL is not set, so the dashboard cannot read the current listings.');
  const res = await fetch(`${String(env.SITE_URL).replace(/\/$/, '')}/listings.json`, {
    cf: { cacheTtl: 60, cacheEverything: true },
  });
  if (!res.ok) throw new Error(`Could not read the current listings from the website (${res.status}).`);
  const all = await res.json();
  // anything the dashboard created is already in KV; keep one copy, not two
  return all.filter((l) => !l.createdInDashboard);
}

/* ---------- http ---------- */
const cookieOf = (req) => (/dash=([^;]+)/.exec(req.headers.get('cookie') || '') || [])[1];

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    const path = url.pathname;
    const secret = env.SESSION_SECRET;

    try {
      /* The website's visitor beacon (stats.mjs). Public, answers nothing, and a failure to
         count must never show on the site, so it swallows its own errors. */
      if (path === '/hit' && req.method === 'POST') {
        try { await recordHit(req, env); } catch (e) { console.error('hit:', e.message); }
        return new Response(null, { status: 204, headers: { 'access-control-allow-origin': 'https://evolvepearlestates.co.ke' } });
      }

      if (!secret || !env.DASH_PASSWORD) return json({ error: 'The dashboard is not configured yet.' }, 503);

      if (path === '/api/login' && req.method === 'POST') {
        const { password } = await req.json().catch(() => ({}));
        if (!sameSecret(password || '', env.DASH_PASSWORD)) return json({ error: 'That password is not right.' }, 401);
        const token = await signSession(secret);
        return json({ ok: true }, 200, { 'set-cookie': `dash=${token}; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=43200` });
      }
      if (path === '/api/logout' && req.method === 'POST') {
        return json({ ok: true }, 200, { 'set-cookie': 'dash=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0' });
      }

      if (path.startsWith('/api/') && !(await verifySession(secret, cookieOf(req)))) {
        return json({ error: 'Please sign in again.' }, 401);
      }

      if (path === '/api/listings' && req.method === 'GET') {
        const c = await content(env);
        const man = await uploadsManifest(env);
        const baseListings = await baseListingsOf(env);
        const all = newestFirst([...baseListings, ...c.added].filter((l) => !c.removed.includes(l.slug)), c.added);
        const ready = (l) => !l.createdInDashboard || !!(l.images && l.images.cover);
        return json({
          listings: byPosition(all.map((l) => {
            const e = c.listings[l.slug];
            const m = e ? { ...l, ...e, alt: { ...l.alt, ...(e.alt || {}) } } : l;
            return {
              slug: m.slug, name: m.name, kind: m.kind, type: m.type, location: m.location,
              address: m.address, status: m.status, featured: !!m.featured, ref: m.ref,
              price: m.price, intro: m.intro, images: m.images, alt: m.alt || {},
              purpose: m.purpose, ...editorFields(m),
              edited: !!e, mine: c.added.some((a) => a.slug === m.slug), draft: !ready(m),
            };
          })),
          removed: c.removed,
          options: { locations: LOCATION_KEYS, types: Object.entries(TYPES).map(([k, v]) => [k, v.label]) },
          photos: Object.keys(man).filter((k) => !k.endsWith('-og')).map((k) => ({ key: k, base: man[k].base, uploaded: true, w: man[k].w, h: man[k].h, widths: man[k].widths })),
        });
      }

      if (path === '/api/listing' && req.method === 'POST') {
        const patch = await req.json();
        const c = await content(env);
        const mine = c.added.find((l) => l.slug === patch.slug);
        if (mine) {
          for (const f of EDITABLE) {
            if (OWNED_BY_APPLY.includes(f)) continue; // applyEdit cleans these
            if (patch[f] !== undefined) mine[f] = f === 'alt' ? { ...mine.alt, ...patch.alt } : patch[f];
          }
          applyEdit(mine, patch);
        } else {
          const base = (await baseListingsOf(env)).find((l) => l.slug === patch.slug);
          if (!base) return json({ error: 'No listing with that reference.' }, 404);
          const next = { ...(c.listings[patch.slug] || {}) };
          for (const f of EDITABLE) {
            if (f !== 'price' && OWNED_BY_APPLY.includes(f)) continue; // cleaned just below
            if (patch[f] !== undefined) next[f] = patch[f];
          }
          Object.assign(next, overrideFields({ ...base, ...next }, patch));
          c.listings[patch.slug] = next;
        }
        await putJson(env, CONTENT_KEY, c);
        return json({ ok: true, slug: patch.slug, draft: !!(mine && !(mine.images && mine.images.cover)) });
      }

      if (path === '/api/listing/create' && req.method === 'POST') {
        const form = await req.json();
        const c = await content(env);
        const baseListings = await baseListingsOf(env);
        const taken = [...baseListings.map((l) => l.slug), ...c.added.map((l) => l.slug), ...c.removed];
        const l = buildListing(form, taken);
        c.added.push(l);
        await putJson(env, CONTENT_KEY, c);
        return json({ ok: true, slug: l.slug, listing: l });
      }

      if (path === '/api/listing/revert' && req.method === 'POST') {
        const { slug } = await req.json();
        const c = await content(env);
        delete c.listings[slug];
        await putJson(env, CONTENT_KEY, c);
        return json({ ok: true });
      }

      if (path === '/api/listing/visibility' && req.method === 'POST') {
        const { slug, hidden } = await req.json();
        const c = await content(env);
        c.removed = c.removed.filter((s) => s !== slug);
        if (hidden) c.removed.push(slug);
        await putJson(env, CONTENT_KEY, c);
        return json({ ok: true, removed: c.removed });
      }

      if (path === '/api/listing/delete' && req.method === 'POST') {
        const { slug } = await req.json();
        const c = await content(env);
        const at = c.added.findIndex((l) => l.slug === slug);
        if (at < 0) return json({ error: 'That listing was not created here, so it can only be hidden.' }, 400);
        c.added.splice(at, 1);
        delete c.listings[slug];
        c.removed = c.removed.filter((s) => s !== slug);
        await putJson(env, CONTENT_KEY, c);
        return json({ ok: true });
      }

      if (path === '/api/photo' && req.method === 'POST') {
        const form = await req.formData();
        const file = form.get('file');
        if (!file || typeof file === 'string') return json({ error: 'No file came through.' }, 400);
        if (!/^image\//.test(file.type || '')) return json({ error: 'That is not an image file.' }, 400);
        if (file.size > MAX_UPLOAD) return json({ error: 'That photograph is over 25MB.' }, 413);

        const asked = photoKey(form.get('key') || file.name.replace(/\.[^.]+$/, '')) || `photo-${Date.now()}`;
        await migrateManifest(env);
        const key = form.get('overwrite') === 'yes' ? asked : await freeKey(asked, (k) => photoRecord(env, k));
        const bytes = await file.arrayBuffer();
        return json({ ok: true, ...(await ingest(env, key, bytes, file.type)) });
      }

      if (path === '/api/photo/delete' && req.method === 'POST') {
        const { key } = await req.json();
        await migrateManifest(env);
        if (!(await photoRecord(env, key))) return json({ error: 'That photo was not uploaded here, so it cannot be deleted here.' }, 400);
        const c = await content(env);
        const baseListings = await baseListingsOf(env);
        const all = [...baseListings, ...c.added];
        const used = all.filter((l) => {
          const e = c.listings[l.slug];
          return JSON.stringify((e && e.images) || l.images || {}).includes(`"${key}`);
        }).map((l) => l.name);
        if (used.length) return json({ error: `Still in use on ${used.join(', ')} — take it off there first.` }, 409);
        const n = await removeUpload(env, key);
        return json({ ok: true, files: n });
      }

      if (path === '/api/publish' && req.method === 'POST') return json(await publish(env));

      if (path === '/api/stats' && req.method === 'GET') return json(await readStats(env, Number(url.searchParams.get('days'))));

      // the interface itself, from the static assets binding
      if (req.method === 'GET' && env.ASSETS) return env.ASSETS.fetch(req);
      return new Response('not found', { status: 404 });
    } catch (e) {
      /* Raw GitHub API errors carry the repo path and a docs.github.com link, and told the
         agency where their site is hosted every time a publish failed. Keep the detail in the
         Worker log, where it is useful, and give the dashboard something it can act on. The
         `GitHub <status>` prefix stays on the thrown Error because commitFile() branches on
         it — only what reaches the browser is rewritten. */
      const raw = e.message || String(e);
      if (/^GitHub \d+/.test(raw)) {
        console.error('publish failed:', raw);
        return json({ error: 'Could not save to the website just now. Try Publish again in a moment; if it keeps failing, let your developer know.' }, 500);
      }
      return json({ error: raw }, 500);
    }
  },
};
