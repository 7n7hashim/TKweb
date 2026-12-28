/* ============================================================================================
   THE DASHBOARD — what the agency uses instead of messaging us.
   Run:  DASH_PASSWORD=something node dashboard/server.mjs      (port 4000, or PORT=…)

   What it does
     • lists every property and development on the site
     • edits the fields that actually change: price, status, availability, whether it is featured
     • uploads photos, resizes them automatically, sets the cover and the gallery, writes alt text
     • hides a listing from the site, and puts it back
     • Publish: rebuilds every page and tells you what changed

   How it fits the existing site
     Nothing here rewrites JavaScript. Edits go to scripts/content.json, which site-data.mjs
     merges over the hand-authored LISTINGS. Photos are resized with sharp — the same library
     optimize-images.mjs uses — into brand_assets/uploads, which is kept separate because
     optimize-images.mjs deletes anything in ITS folder it did not write.

   On Cloudflare later: the two parts that are Node-specific are the resize (sharp → Cloudflare
   Images) and Publish (spawning the generator → a push that triggers the build). Everything
   else is plain HTTP and JSON.
   ============================================================================================ */
import { createServer } from 'node:http';
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync, unlinkSync, statSync } from 'node:fs';
import { execFile } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { parseMultipart } from './multipart.mjs';
import { SHAPES, FORM_VERSION, STALE_FORM, WEBP, AVIF, LOCATION_KEYS, TYPES, EDITABLE, OWNED_BY_APPLY, CONTENT_NOTE, editorFields, overrideFields, applyEdit, slugify, photoKey, freeKey, buildListing, signSession, verifySession, sameSecret, stableJson, newestFirst, byPosition } from './core.mjs';

const ROOT = fileURLToPath(new URL('..', import.meta.url));
const PUBLIC = fileURLToPath(new URL('./public/', import.meta.url));
const CONTENT = join(ROOT, 'scripts/content.json');
const UPLOADS = join(ROOT, 'brand_assets/uploads');
const ORIGINALS = join(UPLOADS, 'originals');
const UP_MANIFEST = join(UPLOADS, 'manifest.json');

const PORT = Number(process.env.PORT) || 4000;
const PASSWORD = process.env.DASH_PASSWORD || 'evolvepearl';
const MAX_UPLOAD = 25 * 1024 * 1024;

mkdirSync(ORIGINALS, { recursive: true });

/* ---------- small io ---------- */
const readJson = (p, fallback) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return fallback; } };
// stableJson, not JSON.stringify: both runtimes must write byte-identical files, or a Publish
// from Cloudflare and one from here would produce diffs against each other forever.
const writeJson = (p, v) => writeFileSync(p, stableJson(v));
const content = () => { const c = readJson(CONTENT, {}); c.listings ||= {}; c.removed ||= []; c.added ||= []; c.note ||= CONTENT_NOTE; return c; };
const upManifest = () => readJson(UP_MANIFEST, {});


/* ---------- sessions ----------
   The same signed cookie the Worker uses, so the tested code path is the one that runs in both
   places — and a restart no longer signs the agency out. SESSION_SECRET is generated per run
   when it is not set, which does sign everyone out on restart; set it to keep sessions. */
const SESSION_SECRET = process.env.SESSION_SECRET || randomBytes(32).toString('hex');

/* ---------- the live data, read fresh so Publish is reflected ---------- */
async function listings() {
  const mod = await import(`../scripts/site-data.mjs?v=${Date.now()}`);
  return mod;
}

/* ---------- resize one upload into every shape the site uses ---------- */
/* Uploads run ONE AT A TIME. ingestOne reads manifest.json, awaits several sharp passes, then
   writes the whole file back — and Node is single-threaded but not single-tasked, so two uploads
   in flight interleave at every await and the second one's write drops the first one's entries.
   That is the bug that lost three of PineCrest's photographs on Cloudflare (where it is fixed by
   giving each photograph its own KV record). Here the manifest is one file, and it is the file
   the repo commits, so the fix is a queue instead: correct, and a batch upload is sequential
   anyway. The queue never holds a rejection, or one failed upload would fail every later one. */
let queue = Promise.resolve();
function ingest(...args) {
  const run = queue.then(() => ingestOne(...args), () => ingestOne(...args));
  queue = run.catch(() => {});
  return run;
}

async function ingestOne(key, buffer, shapes = ['cover', 'gallery', 'portrait']) {
  const meta = await sharp(buffer).metadata();
  const W = meta.width, H = meta.height;
  if (!W || !H) throw new Error('that file is not an image I can read');

  const man = upManifest();
  const written = [];

  for (const shape of shapes) {
    const { ratio, widths, suffix } = SHAPES[shape];
    const slug = key + suffix;
    // centre crop to the shape's ratio, then down to each width the site asks for
    let cw = Math.min(W, H * ratio), ch = cw / ratio;
    cw = Math.round(cw); ch = Math.round(ch);
    const left = Math.round((W - cw) / 2), top = Math.round((H - ch) / 2);
    const crop = sharp(buffer).extract({ left, top, width: cw, height: ch });

    // never upscale: drop ladder steps wider than the source crop
    const ws = widths.filter((w) => w <= cw);
    if (!ws.length) ws.push(cw);

    for (const w of ws) {
      const base = crop.clone().resize({ width: w });
      await base.clone().webp(WEBP).toFile(join(UPLOADS, `${slug}-${w}.webp`));
      await base.clone().avif(AVIF).toFile(join(UPLOADS, `${slug}-${w}.avif`));
      written.push(`${slug}-${w}`);
    }
    const maxW = ws[ws.length - 1];
    man[slug] = { widths: ws, w: maxW, h: Math.round(maxW / ratio), avif: true };

    // covers also get the 1200×630 share card the generator looks for
    if (shape === 'cover') {
      const r = 1200 / 630;
      let ow = Math.min(W, H * r), oh = ow / r;
      ow = Math.round(ow); oh = Math.round(oh);
      await sharp(buffer)
        .extract({ left: Math.round((W - ow) / 2), top: Math.round((H - oh) / 2), width: ow, height: oh })
        .resize(1200, 630).jpeg({ quality: 80, mozjpeg: true })
        .toFile(join(UPLOADS, `${slug}-og.jpg`));
      man[`${slug}-og`] = { file: `${slug}-og.jpg`, w: 1200, h: 630 };
    }
  }
  writeJson(UP_MANIFEST, man);
  return { key, written, w: W, h: H };
}

/* ---------- delete every file an upload produced ---------- */
function removeUpload(key) {
  const man = upManifest();
  const keys = Object.keys(man).filter((k) => k === key || k.startsWith(key + '-'));
  let n = 0;
  for (const f of readdirSync(UPLOADS)) {
    const stem = f.replace(/-(?:\d+\.(?:webp|avif)|og\.jpg)$/, '');
    if (stem === key || keys.includes(stem)) {
      try { unlinkSync(join(UPLOADS, f)); n++; } catch {}
    }
  }
  for (const k of keys) delete man[k];
  writeJson(UP_MANIFEST, man);
  for (const f of readdirSync(ORIGINALS)) {
    if (f.replace(/\.[^.]+$/, '') === key) { try { unlinkSync(join(ORIGINALS, f)); } catch {} }
  }
  return n;
}

/* ---------- Publish: run the generator, then Tailwind ---------- */
const run = (cmd, args) => new Promise((resolve) => {
  execFile(cmd, args, { cwd: ROOT, maxBuffer: 8 * 1024 * 1024, timeout: 240000 }, (err, stdout, stderr) =>
    resolve({ ok: !err, out: (stdout || '') + (stderr || '') }));
});

async function publish() {
  const steps = [];
  const gen = await run('node', ['scripts/build-pages.mjs']);
  steps.push({ step: 'Rebuild the pages', ...gen });
  if (!gen.ok) return { ok: false, steps };
  const tw = await run('npx', ['tailwindcss', '-i', 'assets/tw-input.css', '-o', 'assets/tailwind.css', '--minify']);
  steps.push({ step: 'Rebuild the styles', ...tw });
  return { ok: steps.every((s) => s.ok), steps };
}

/* ---------- http ---------- */
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json', '.webp': 'image/webp', '.avif': 'image/avif', '.jpg': 'image/jpeg', '.png': 'image/png', '.svg': 'image/svg+xml' };

const send = (res, code, body, type = 'application/json', extra = {}) =>
  res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store', ...extra }).end(body);
const json = (res, code, v, extra) => send(res, code, JSON.stringify(v), 'application/json', extra);

const body = (req) => new Promise((resolve, reject) => {
  const chunks = []; let n = 0;
  req.on('data', (c) => { n += c.length; if (n > MAX_UPLOAD) { reject(new Error('too large')); req.destroy(); } else chunks.push(c); });
  req.on('end', () => resolve(Buffer.concat(chunks)));
  req.on('error', reject);
});

const sessionOf = (req) => (/dash=([^;]+)/.exec(req.headers.cookie || '') || [])[1];

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;

  try {
    /* --- sign in --- */
    if (path === '/api/login' && req.method === 'POST') {
      const { password } = JSON.parse((await body(req)).toString('utf8') || '{}');
      if (!sameSecret(password || '', PASSWORD)) return json(res, 401, { error: 'That password is not right.' });
      const token = await signSession(SESSION_SECRET);
      return json(res, 200, { ok: true }, { 'set-cookie': `dash=${token}; HttpOnly; SameSite=Strict; Path=/; Max-Age=43200` });
    }
    if (path === '/api/logout' && req.method === 'POST') {
      return json(res, 200, { ok: true }, { 'set-cookie': 'dash=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
    }

    /* --- the page and its assets are public; everything else needs a session --- */
    const isApi = path.startsWith('/api/');
    if (isApi && !(await verifySession(SESSION_SECRET, sessionOf(req)))) return json(res, 401, { error: 'Please sign in again.' });

    /* --- listings --- */
    if (path === '/api/listings' && req.method === 'GET') {
      const { LISTINGS, BRAND } = await listings();
      const c = content();
      const man = { ...readJson(join(ROOT, 'brand_assets/optimized/manifest.json'), {}), ...upManifest() };
      const up = upManifest();
      // drafts are created-but-photoless, so site-data.mjs keeps them off the site — but the
      // dashboard must still show them, or they would be invisible and unfinishable
      const live = LISTINGS.map((l) => l.slug);
      const all = newestFirst([...LISTINGS, ...c.added.filter((l) => !live.includes(l.slug))], c.added);
      return json(res, 200, {
        listings: byPosition(all.map((l) => ({
          slug: l.slug, name: l.name, kind: l.kind, type: l.type, location: l.location,
          address: l.address, status: l.status, featured: !!l.featured, ref: l.ref,
          price: l.price, intro: l.intro, images: l.images, alt: l.alt || {},
          purpose: l.purpose, ...editorFields(l),
          edited: !!c.listings[l.slug],
          mine: c.added.some((a) => a.slug === l.slug),
          draft: !live.includes(l.slug),
          url: live.includes(l.slug) ? `${BRAND.siteUrl.replace(/\/$/, '')}/listing-${l.slug}.html` : null,
        }))),
        removed: c.removed,
        options: { locations: LOCATION_KEYS, types: Object.entries(TYPES).map(([k, v]) => [k, v.label]) },
        photos: Object.keys(man).filter((k) => !k.endsWith('-og')).map((k) => ({
          key: k, dir: up[k] ? 'uploads' : 'optimized', uploaded: !!up[k], w: man[k].w, h: man[k].h,
          widths: man[k].widths,
        })),
      });
    }

    /* --- save one listing's editable fields --- */
    if (path === '/api/listing' && req.method === 'POST') {
      if (req.headers['x-dash-form'] !== FORM_VERSION) return json(res, 409, { error: STALE_FORM });
      const patch = JSON.parse((await body(req)).toString('utf8') || '{}');
      const { slug } = patch;
      if (!slug) return json(res, 400, { error: 'Which listing?' });
      const c = content();
      const mine = c.added.find((l) => l.slug === slug);
      const { LISTINGS } = await listings();
      // a listing the dashboard created may be a draft, so it is not in LISTINGS yet
      if (!mine && !LISTINGS.some((l) => l.slug === slug)) return json(res, 404, { error: 'No listing with that reference.' });

      // only the fields the dashboard owns — never a blind merge of whatever was posted
      const FIELDS = EDITABLE;
      if (mine) {
        // edit the created listing in place; an overrides layer on top of it would be a
        // second copy of the same fields and they would drift
        for (const f of FIELDS) {
          if (OWNED_BY_APPLY.includes(f)) continue; // applyEdit cleans these
          if (patch[f] !== undefined) mine[f] = f === 'alt' ? { ...mine.alt, ...patch.alt } : patch[f];
        }
        applyEdit(mine, patch);
      } else {
        const base = LISTINGS.find((l) => l.slug === slug);
        const next = { ...(c.listings[slug] || {}) };
        for (const f of FIELDS) {
          if (f !== 'price' && OWNED_BY_APPLY.includes(f)) continue; // cleaned just below
          if (patch[f] !== undefined) next[f] = patch[f];
        }
        Object.assign(next, overrideFields({ ...base, ...next }, patch));
        c.listings[slug] = next;
      }
      writeJson(CONTENT, c);
      return json(res, 200, { ok: true, slug, draft: !!(mine && !(mine.images && mine.images.cover)) });
    }

    /* --- create a brand-new listing --- */
    if (path === '/api/listing/create' && req.method === 'POST') {
      const form = JSON.parse((await body(req)).toString('utf8') || '{}');
      const { LISTINGS } = await listings();
      const c = content();
      const taken = [...LISTINGS.map((l) => l.slug), ...c.added.map((l) => l.slug), ...c.removed];
      const l = buildListing(form, taken);
      c.added.push(l);
      writeJson(CONTENT, c);
      return json(res, 200, { ok: true, slug: l.slug, listing: l });
    }

    /* --- delete a listing the dashboard created (the hand-authored ones only hide) --- */
    if (path === '/api/listing/delete' && req.method === 'POST') {
      const { slug } = JSON.parse((await body(req)).toString('utf8') || '{}');
      const c = content();
      const at = c.added.findIndex((l) => l.slug === slug);
      if (at < 0) return json(res, 400, { error: 'That listing was not created here, so it can only be hidden.' });
      c.added.splice(at, 1);
      delete c.listings[slug];
      c.removed = c.removed.filter((s) => s !== slug);
      writeJson(CONTENT, c);
      return json(res, 200, { ok: true });
    }

    /* --- revert one listing to what site-data.mjs says --- */
    if (path === '/api/listing/revert' && req.method === 'POST') {
      const { slug } = JSON.parse((await body(req)).toString('utf8') || '{}');
      const c = content();
      delete c.listings[slug];
      writeJson(CONTENT, c);
      return json(res, 200, { ok: true });
    }

    /* --- hide / show a listing --- */
    if (path === '/api/listing/visibility' && req.method === 'POST') {
      const { slug, hidden } = JSON.parse((await body(req)).toString('utf8') || '{}');
      const c = content();
      c.removed = c.removed.filter((s) => s !== slug);
      if (hidden) c.removed.push(slug);
      writeJson(CONTENT, c);
      return json(res, 200, { ok: true, removed: c.removed });
    }

    /* --- upload a photo --- */
    if (path === '/api/photo' && req.method === 'POST') {
      const raw = await body(req);
      const { fields, files } = parseMultipart(raw, req.headers['content-type']);
      // the browser also sends its own resized copies (crop:*), for the Worker; sharp does better here
      const f = files.find((x) => x.name === 'file');
      if (!f) return json(res, 400, { error: 'No file came through.' });
      if (!/^image\//.test(f.type || '')) return json(res, 400, { error: 'That is not an image file.' });

      const asked = photoKey(fields.key || f.filename.replace(/\.[^.]+$/, '')) || `photo-${Date.now()}`;
      const man = upManifest();
      const key = fields.overwrite === 'yes' ? asked : await freeKey(asked, (k) => Boolean(man[k]));
      writeFileSync(join(ORIGINALS, key + (extname(f.filename) || '.jpg')), f.data);
      const out = await ingest(key, f.data);
      return json(res, 200, { ok: true, ...out });
    }

    /* --- delete a photo (uploads only; the originals in JOBS are ours, not theirs) --- */
    if (path === '/api/photo/delete' && req.method === 'POST') {
      const { key } = JSON.parse((await body(req)).toString('utf8') || '{}');
      if (!upManifest()[key]) return json(res, 400, { error: 'That photo was not uploaded here, so it cannot be deleted here.' });
      /* LISTINGS leaves DRAFTS out — a listing created here with no cover photo is kept off the
         site by ready() in site-data.mjs. Checking only LISTINGS therefore left a draft's
         photographs unprotected, while the Worker checks [...base, ...added] and refuses. The
         two runtimes must answer this the same way, so look in `added` as well. */
      const { LISTINGS } = await listings();
      const drafts = content().added.filter((a) => !LISTINGS.some((l) => l.slug === a.slug));
      const used = [...LISTINGS, ...drafts]
        .filter((l) => JSON.stringify(l.images || {}).includes(`"${key}`)).map((l) => l.name);
      if (used.length) return json(res, 409, { error: `Still in use on ${used.join(', ')} — take it off there first.` });
      const n = removeUpload(key);
      return json(res, 200, { ok: true, files: n });
    }

    /* --- visitor numbers are counted by the Cloudflare Worker only (stats.mjs) --- */
    if (path === '/api/stats' && req.method === 'GET') return json(res, 200, { unavailable: true });

    /* --- publish --- */
    if (path === '/api/publish' && req.method === 'POST') {
      const r = await publish();
      return json(res, r.ok ? 200 : 500, r);
    }

    /* --- serve the dashboard, and the site's images so the UI can show them --- */
    if (req.method === 'GET') {
      if (path.startsWith('/brand_assets/')) {
        const file = join(ROOT, normalize(path).replace(/^(\.\.[/\\])+/, ''));
        if (file.startsWith(join(ROOT, 'brand_assets')) && existsSync(file) && statSync(file).isFile()) {
          return send(res, 200, readFileSync(file), MIME[extname(file)] || 'application/octet-stream');
        }
        return send(res, 404, 'not found', 'text/plain');
      }
      const name = path === '/' ? 'index.html' : normalize(path).replace(/^(\.\.[/\\])+/, '').replace(/^\//, '');
      const file = join(PUBLIC, name);
      if (file.startsWith(PUBLIC) && existsSync(file) && statSync(file).isFile()) {
        return send(res, 200, readFileSync(file), MIME[extname(file)] || 'text/plain');
      }
    }
    return send(res, 404, 'not found', 'text/plain');
  } catch (e) {
    return json(res, 500, { error: e.message || String(e) });
  }
}).listen(PORT, () => {
  console.log(`Dashboard on http://localhost:${PORT}`);
  if (!process.env.DASH_PASSWORD) console.log('No DASH_PASSWORD set — using the default. Set one before this is on a real host.');
});
