/* ============================================================================================
   THE DASHBOARD ON CLOUDFLARE — the same interface and the same rules as dashboard/server.mjs,
   with the three Node-specific parts replaced:

     resize    sharp (a native binary, which will not run in a Worker)  →  the browser that
                                                                           uploads, or failing
                                                                           that the Images binding
     state     files on disk                                            →  D1 + R2
     publish   spawning the generator                                   →  a commit to GitHub,
                                                                           which the host builds

   Everything else — the API, the session rules, the listing factory, the field whitelist — is
   imported from dashboard/core.mjs, so it cannot drift from the local server.

   Bindings and secrets are listed in dashboard/README.md and wrangler.toml.
   ============================================================================================ */
import { recordHit, readStats } from './stats.mjs';
import { loadContent, changeContent, photoRecord, putPhoto, deletePhoto, uploadsManifest } from './store.mjs';
import {
  SHAPES, FORM_VERSION, STALE_FORM, cropPlan, LOCATION_KEYS, TYPES, editorFields, saveEdit, attachPhoto,
  photoKey, freeKey, buildListing, signSession, verifySession, sameSecret,
  stableJson, newestFirst, byPosition } from './core.mjs';

const MAX_UPLOAD = 25 * 1024 * 1024;

const json = (v, status = 200, headers = {}) =>
  new Response(JSON.stringify(v), { status, headers: { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers } });

/* ---------- state lives in D1 between publishes (store.mjs) ----------
   The database is the visitor counter's; the binding keeps its first name, STATS. */
const content = (env) => loadContent(env.STATS);

/* ---------- photographs the browser has already resized (2026-12-27) ----------
   The Images binding allows 5,000 unique resizes a month on the free plan, about five per
   photograph, so ~1,000 photographs — and he was most of the way there. The upload form now
   makes every size itself and sends them beside the photograph as `crop:<name>` files.
   Each one is measured before anything is stored: a wrong size here is a stretched picture or
   a 404 on a live page. IMAGES.info() is free and does not count towards the allowance.
   Returns null when there is nothing usable, and ingest() below does the work instead, so an
   old browser or a dashboard tab left open since before this still uploads.
   No AVIF: no browser's canvas can write it. The entry says `avif: false` and the generator
   serves the WebP alone. */
const MAX_CROP = 5 * 1024 * 1024;
async function cropsFrom(env, form) {
  const W = Number(form.get('w')), H = Number(form.get('h'));
  if (!(W > 0 && H > 0)) return null;
  try {
    return await Promise.all(cropPlan(W, H).map(async (c) => {
      const f = form.get(`crop:${c.name}`);
      if (!f || typeof f === 'string' || !f.size || f.size > MAX_CROP) throw new Error(`${c.name} missing or too large`);
      const bytes = await f.arrayBuffer();
      const is = await env.IMAGES.info(bytes.slice(0));
      if (is.width !== c.w || is.height !== c.h || is.format !== c.format) throw new Error(`${c.name} is ${is.format} ${is.width}x${is.height}, wanted ${c.format} ${c.w}x${c.h}`);
      return { ...c, bytes };
    }));
  } catch (e) {
    console.error('browser crops not used:', e.message);
    return null;
  }
}

async function ingestCrops(env, key, bytes, contentType, crops, W, H) {
  const base = mediaBase(env);
  const man = {};
  const written = [];
  const files = [[`originals/${key}`, bytes, contentType]];
  for (const c of crops) {
    if (c.shape === 'og') {
      files.push([`${key}-og.jpg`, c.bytes, c.format]);
      man[`${key}-og`] = { file: `${key}-og.jpg`, w: c.w, h: c.h, base };
      continue;
    }
    const slug = key + c.suffix;
    files.push([`${slug}-${c.w}.webp`, c.bytes, c.format]);
    written.push(`${slug}-${c.w}`);
    const e = (man[slug] ||= { widths: [], avif: false, base });
    e.widths.push(c.w); e.w = c.w; e.h = c.h;   // the plan runs narrow to wide, so the last is the widest
  }
  await Promise.all(files.map(([name, body, type]) => env.MEDIA.put(name, body, { httpMetadata: { contentType: type } })));
  await putPhoto(env.STATS, key, man);
  return { key, written, w: W, h: H, photos: photoList(man) };
}

// a photo library, or one photograph's part of it, as the page is sent it
const photoList = (man) => Object.keys(man).filter((k) => !k.endsWith('-og'))
  .map((k) => ({ key: k, base: man[k].base, uploaded: true, w: man[k].w, h: man[k].h, widths: man[k].widths }));

const mediaBase = (env) => {
  const base = String(env.PUBLIC_MEDIA_BASE || '').replace(/\/$/, '');
  if (!base) throw new Error('PUBLIC_MEDIA_BASE is not set, so uploaded photographs would have no address on the site.');
  return base;
};

/* ---------- resize, through the Images binding: the fallback ----------
   Same shapes and widths as optimize-images.mjs and the Node server, so a photo uploaded here
   is indistinguishable on the site from one uploaded locally. Each output goes to R2; the
   manifest entry carries `base`, the public URL the site will read them from, which is what
   lets the built pages point at R2 without the photographs ever being committed. */
async function ingest(env, key, bytes, contentType) {
  const base = mediaBase(env);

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
  await putPhoto(env.STATS, key, man);
  return { key, written, w: W, h: H, photos: photoList(man) };
}

async function removeUpload(env, key) {
  const man = (await photoRecord(env.STATS, key)) || {};
  const slugs = Object.keys(man);
  const doomed = [`originals/${key}`];
  for (const s of slugs) {
    if (man[s].file) { doomed.push(man[s].file); continue; }
    for (const w of man[s].widths) doomed.push(`${s}-${w}.webp`, `${s}-${w}.avif`);
  }
  // R2 deletes up to 1000 keys a call, which is far more than one photo produces
  await env.MEDIA.delete(doomed);
  await deletePhoto(env.STATS, key);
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

  const man = await uploadsManifest(env.STATS);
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
   not be. The listings the dashboard itself created come from D1 and are added on top. */
async function siteListingsOf(env) {
  if (!env.SITE_URL) throw new Error('SITE_URL is not set, so the dashboard cannot read the current listings.');
  const res = await fetch(`${String(env.SITE_URL).replace(/\/$/, '')}/listings.json`, {
    cf: { cacheTtl: 60, cacheEverything: true },
  });
  if (!res.ok) throw new Error(`Could not read the current listings from the website (${res.status}).`);
  return res.json();
}
// anything the dashboard created is already in D1; keep one copy, not two
const baseListingsOf = async (env) => (await siteListingsOf(env)).filter((l) => !l.createdInDashboard);
// the hand-authored listing with this slug; undefined for one made in the dashboard
const baseOf = async (env, c, slug) => (c.added.some((l) => l.slug === slug) ? undefined
  : (await baseListingsOf(env)).find((l) => l.slug === slug));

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
        const man = await uploadsManifest(env.STATS);
        const onSite = await siteListingsOf(env);
        const live = new Set(onSite.map((l) => l.slug));
        const site = String(env.SITE_URL).replace(/\/$/, '');
        const baseListings = onSite.filter((l) => !l.createdInDashboard);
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
              // its page on the website, or null while it has none (not published yet)
              url: live.has(m.slug) ? `${site}/listing-${m.slug}.html` : null,
            };
          })),
          removed: c.removed,
          options: { shapes: SHAPES, locations: LOCATION_KEYS, types: Object.entries(TYPES).map(([k, v]) => [k, v.label]) },
          photos: photoList(man),
        });
      }

      if (path === '/api/listing' && req.method === 'POST') {
        if (req.headers.get('x-dash-form') !== FORM_VERSION) return json({ error: STALE_FORM }, 409);
        const patch = await req.json();
        const saved = await changeContent(env.STATS, async (c) => saveEdit(c, patch, await baseOf(env, c, patch.slug)));
        if (!saved) return json({ error: 'No listing with that reference.' }, 404);
        return json({ ok: true, slug: patch.slug, draft: !!(saved.createdInDashboard && !(saved.images && saved.images.cover)) });
      }

      if (path === '/api/listing/create' && req.method === 'POST') {
        const form = await req.json();
        const baseListings = await baseListingsOf(env);
        const l = await changeContent(env.STATS, (c) => {
          const made = buildListing(form, [...baseListings.map((x) => x.slug), ...c.added.map((x) => x.slug), ...c.removed]);
          c.added.push(made);
          return made;
        });
        return json({ ok: true, slug: l.slug, listing: l });
      }

      if (path === '/api/listing/revert' && req.method === 'POST') {
        const { slug } = await req.json();
        await changeContent(env.STATS, (c) => { delete c.listings[slug]; });
        return json({ ok: true });
      }

      if (path === '/api/listing/visibility' && req.method === 'POST') {
        const { slug, hidden } = await req.json();
        const removed = await changeContent(env.STATS, (c) => {
          c.removed = c.removed.filter((s) => s !== slug);
          if (hidden) c.removed.push(slug);
          return c.removed;
        });
        return json({ ok: true, removed });
      }

      if (path === '/api/listing/delete' && req.method === 'POST') {
        const { slug } = await req.json();
        const gone = await changeContent(env.STATS, (c) => {
          const at = c.added.findIndex((l) => l.slug === slug);
          if (at < 0) return false;
          c.added.splice(at, 1);
          delete c.listings[slug];
          c.removed = c.removed.filter((s) => s !== slug);
          return true;
        });
        if (!gone) return json({ error: 'That listing was not created here, so it can only be hidden.' }, 400);
        return json({ ok: true });
      }

      if (path === '/api/photo' && req.method === 'POST') {
        // an older copy of the page does not say which listing, so its photographs would be on none
        if (req.headers.get('x-dash-form') !== FORM_VERSION || !url.searchParams.get('listing')) return json({ error: STALE_FORM }, 409);
        const slug = url.searchParams.get('listing');
        const form = await req.formData();
        const file = form.get('file');
        if (!file || typeof file === 'string') return json({ error: 'No file came through.' }, 400);
        if (!/^image\//.test(file.type || '')) return json({ error: 'That is not an image file.' }, 400);
        if (file.size > MAX_UPLOAD) return json({ error: 'That photograph is over 25MB.' }, 413);

        const asked = photoKey(form.get('key') || file.name.replace(/\.[^.]+$/, '')) || `photo-${Date.now()}`;
        const key = form.get('overwrite') === 'yes' ? asked : await freeKey(asked, (k) => photoRecord(env.STATS, k));
        const bytes = await file.arrayBuffer();
        const crops = await cropsFrom(env, form);
        const done = crops
          ? await ingestCrops(env, key, bytes, file.type, crops, Number(form.get('w')), Number(form.get('h')))
          : await ingest(env, key, bytes, file.type);
        const images = await changeContent(env.STATS, async (c) => attachPhoto(c, slug, key, await baseOf(env, c, slug)));
        if (!images) return json({ error: 'That property is no longer here, so the photograph was not added.' }, 404);
        return json({ ok: true, resizedBy: crops ? 'browser' : 'cloudflare', ...done, images });
      }

      if (path === '/api/photo/delete' && req.method === 'POST') {
        const { key } = await req.json();
        if (!(await photoRecord(env.STATS, key))) return json({ error: 'That photo was not uploaded here, so it cannot be deleted here.' }, 400);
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
      /* The same for the database: "KV put() limit exceeded for the day" meant nothing to him. */
      if (/D1_|SQLITE_|limit exceeded/i.test(raw)) {
        console.error('storage failed:', raw);
        if (/UNIQUE constraint/i.test(raw)) return json({ error: 'A listing with that name was created a moment ago. Refresh the page to see it.' }, 409);
        return json({ error: 'That could not be saved or loaded just now. Try again in a moment; if it keeps failing, let your developer know.' }, 500);
      }
      return json({ error: raw }, 500);
    }
  },
};
