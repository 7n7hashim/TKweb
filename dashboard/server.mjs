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
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { extname, join, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';
import { parseMultipart } from './multipart.mjs';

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

/* ---------- the shapes a listing photo is used at, matching optimize-images.mjs ---------- */
const SHAPES = {
  cover:    { ratio: 3 / 2,        widths: [640, 1080, 1600], suffix: '' },
  gallery:  { ratio: 1080 / 920,   widths: [640, 1080],       suffix: '-g' },
  portrait: { ratio: 4 / 5,        widths: [480, 800],        suffix: '-p' },
};
const WEBP = { quality: 78, effort: 5 };
const AVIF = { quality: 52, effort: 5 };

/* ---------- small io ---------- */
const readJson = (p, fallback) => { try { return JSON.parse(readFileSync(p, 'utf8')); } catch { return fallback; } };
const writeJson = (p, v) => writeFileSync(p, JSON.stringify(v, null, 1) + '\n');
const content = () => { const c = readJson(CONTENT, {}); c.listings ||= {}; c.removed ||= []; c.added ||= []; return c; };
const upManifest = () => readJson(UP_MANIFEST, {});

const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/* ---------- building a brand-new listing ----------
   The generator dereferences a lot of a listing without guarding, so a half-filled one breaks
   the build rather than rendering oddly. This fills EVERY field it reads, from the handful the
   form actually asks for. Anything derived is marked so, and the agency can edit it afterwards
   like any other listing. */
const LOCATION_KEYS = ['westlands', 'kilimani', 'lavington', 'kileleshwa', 'upper-hill', 'karen', 'syokimau'];
const TYPES = {
  apartment: { label: 'Apartment', plural: 'Apartments', category: 'residential' },
  house: { label: 'House', plural: 'Houses', category: 'residential' },
  penthouse: { label: 'Penthouse', plural: 'Penthouses', category: 'residential' },
  office: { label: 'Office', plural: 'Offices', category: 'commercial' },
  land: { label: 'Land', plural: 'Land', category: 'land' },
};

function buildListing(form, existingSlugs) {
  const name = String(form.name || '').trim();
  if (!name) throw new Error('Give the property a name.');

  const typeKey = TYPES[form.type] ? form.type : 'apartment';
  const t = TYPES[typeKey];
  const kind = form.kind === 'development' ? 'development' : 'property';
  const purpose = form.purpose === 'rent' ? 'rent' : 'sale';
  const location = LOCATION_KEYS.includes(form.location) ? form.location : 'westlands';

  let slug = slugify(name);
  if (!slug) throw new Error('That name has no letters or numbers in it.');
  let n = 2; const base = slug;
  while (existingSlugs.includes(slug)) slug = `${base}-${n++}`;

  const num = String(form.priceNum || '').replace(/[^\d.]/g, '');
  if (!num || !(parseFloat(num) > 0)) throw new Error('Give the price as a number, for example 18.2.');
  const unit = ['M', 'K', ''].includes(form.priceUnit) ? form.priceUnit : 'M';
  const label = String(form.priceLabel || '').trim() || `KES ${num}${unit}${purpose === 'rent' ? ' a month' : ''}`;

  const beds = String(form.beds ?? '').trim() || '0';
  const baths = String(form.baths ?? '').trim() || '0';
  const area = String(form.area ?? '').trim();
  const intro = String(form.intro || '').trim()
    || `${t.label} ${purpose === 'rent' ? 'to let' : 'for sale'} in ${location.replace(/-/g, ' ')}, Nairobi.`;

  // three figures for the spec strip; land and offices have no bedrooms to show
  const facts = t.category === 'residential'
    ? [[beds, 'BR', beds === '1' ? 'bedroom' : 'bedrooms'], [baths, '', baths === '1' ? 'bathroom' : 'bathrooms'], [area || '—', '', area ? 'm²' : 'area on request']]
    : [[area || '—', '', area ? 'm²' : 'area on request'], ['', '', t.label], [num, unit, purpose === 'rent' ? 'a month' : 'asking']];

  const l = {
    slug, kind, name,
    purpose, type: kind === 'development' ? t.plural : t.label,
    category: t.category,
    location,
    address: String(form.address || '').trim() || `${location.replace(/-/g, ' ')}, Nairobi`,
    status: String(form.status || '').trim() || (purpose === 'rent' ? 'To let' : 'For sale'),
    featured: !!form.featured,
    ref: String(form.ref || '').trim().toUpperCase() || `EP-${String(Date.now()).slice(-5)}`,
    intro,
    // the listing page sets the second part in heavy weight, so it needs two
    headline: [name.split(/[,—–-]/)[0].trim() || name, `in ${location.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}.`],
    about: [intro],
    price: { label, num, unit, note: purpose === 'rent' ? 'a month' : 'asking price', ...(kind === 'development' ? { from: true } : {}) },
    beds, baths, area: area || '—', areaUnit: 'm²',
    facts,
    nearby: [],
    images: { cover: null, gallery: [] },
    alt: {},
    createdInDashboard: true,
  };

  if (kind === 'development') { l.units = []; l.highlights = []; l.amenities = []; l.completion = l.status; }
  else { l.tenure = purpose === 'rent' ? 'Rental' : 'Sale'; l.features = []; }
  return l;
}

/* ---------- sessions ---------- */
const sessions = new Set();
const safeEqual = (a, b) => {
  const x = Buffer.from(String(a)), y = Buffer.from(String(b));
  return x.length === y.length && timingSafeEqual(x, y);
};

/* ---------- the live data, read fresh so Publish is reflected ---------- */
async function listings() {
  const mod = await import(`../scripts/site-data.mjs?v=${Date.now()}`);
  return mod;
}

/* ---------- resize one upload into every shape the site uses ---------- */
async function ingest(key, buffer, shapes = ['cover', 'gallery', 'portrait']) {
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

const sessionOf = (req) => (/dash=([A-Za-z0-9]+)/.exec(req.headers.cookie || '') || [])[1];

createServer(async (req, res) => {
  const url = new URL(req.url, 'http://localhost');
  const path = url.pathname;

  try {
    /* --- sign in --- */
    if (path === '/api/login' && req.method === 'POST') {
      const { password } = JSON.parse((await body(req)).toString('utf8') || '{}');
      if (!safeEqual(password || '', PASSWORD)) return json(res, 401, { error: 'That password is not right.' });
      const sid = randomBytes(18).toString('hex');
      sessions.add(sid);
      return json(res, 200, { ok: true }, { 'set-cookie': `dash=${sid}; HttpOnly; SameSite=Strict; Path=/` });
    }
    if (path === '/api/logout' && req.method === 'POST') {
      sessions.delete(sessionOf(req));
      return json(res, 200, { ok: true }, { 'set-cookie': 'dash=; HttpOnly; SameSite=Strict; Path=/; Max-Age=0' });
    }

    /* --- the page and its assets are public; everything else needs a session --- */
    const isApi = path.startsWith('/api/');
    if (isApi && !sessions.has(sessionOf(req))) return json(res, 401, { error: 'Please sign in again.' });

    /* --- listings --- */
    if (path === '/api/listings' && req.method === 'GET') {
      const { LISTINGS } = await listings();
      const c = content();
      const man = { ...readJson(join(ROOT, 'brand_assets/optimized/manifest.json'), {}), ...upManifest() };
      const up = upManifest();
      // drafts are created-but-photoless, so site-data.mjs keeps them off the site — but the
      // dashboard must still show them, or they would be invisible and unfinishable
      const live = LISTINGS.map((l) => l.slug);
      const all = [...LISTINGS, ...c.added.filter((l) => !live.includes(l.slug))];
      return json(res, 200, {
        listings: all.map((l) => ({
          slug: l.slug, name: l.name, kind: l.kind, type: l.type, location: l.location,
          address: l.address, status: l.status, featured: !!l.featured, ref: l.ref,
          price: l.price, intro: l.intro, images: l.images, alt: l.alt || {},
          edited: !!c.listings[l.slug],
          mine: c.added.some((a) => a.slug === l.slug),
          draft: !live.includes(l.slug),
        })),
        removed: c.removed,
        options: { locations: LOCATION_KEYS, types: Object.entries(TYPES).map(([k, v]) => [k, v.label]) },
        photos: Object.keys(man).filter((k) => !k.endsWith('-og')).map((k) => ({
          key: k, dir: up[k] ? 'uploads' : 'optimized', uploaded: !!up[k], w: man[k].w, h: man[k].h,
        })),
      });
    }

    /* --- save one listing's editable fields --- */
    if (path === '/api/listing' && req.method === 'POST') {
      const patch = JSON.parse((await body(req)).toString('utf8') || '{}');
      const { slug } = patch;
      if (!slug) return json(res, 400, { error: 'Which listing?' });
      const c = content();
      const mine = c.added.find((l) => l.slug === slug);
      const { LISTINGS } = await listings();
      // a listing the dashboard created may be a draft, so it is not in LISTINGS yet
      if (!mine && !LISTINGS.some((l) => l.slug === slug)) return json(res, 404, { error: 'No listing with that reference.' });

      // only the fields the dashboard owns — never a blind merge of whatever was posted
      const FIELDS = ['status', 'intro', 'featured', 'images', 'alt', 'price'];
      if (mine) {
        // edit the created listing in place; an overrides layer on top of it would be a
        // second copy of the same fields and they would drift
        for (const f of FIELDS) if (patch[f] !== undefined) mine[f] = f === 'alt' ? { ...mine.alt, ...patch.alt } : patch[f];
        if (patch.price) mine.price = { ...mine.price, ...patch.price };
      } else {
        const next = { ...(c.listings[slug] || {}) };
        for (const f of FIELDS) if (patch[f] !== undefined) next[f] = patch[f];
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
      if (!files.length) return json(res, 400, { error: 'No file came through.' });
      const f = files[0];
      if (!/^image\//.test(f.type || '')) return json(res, 400, { error: 'That is not an image file.' });

      const key = slugify(fields.key || f.filename.replace(/\.[^.]+$/, '')) || `photo-${Date.now()}`;
      const man = upManifest();
      if (man[key] && fields.overwrite !== 'yes') {
        return json(res, 409, { error: `There is already a photo called "${key}". Rename it, or replace it.` });
      }
      writeFileSync(join(ORIGINALS, key + (extname(f.filename) || '.jpg')), f.data);
      const out = await ingest(key, f.data);
      return json(res, 200, { ok: true, ...out });
    }

    /* --- delete a photo (uploads only; the originals in JOBS are ours, not theirs) --- */
    if (path === '/api/photo/delete' && req.method === 'POST') {
      const { key } = JSON.parse((await body(req)).toString('utf8') || '{}');
      if (!upManifest()[key]) return json(res, 400, { error: 'That photo was not uploaded here, so it cannot be deleted here.' });
      const { LISTINGS } = await listings();
      const used = LISTINGS.filter((l) => JSON.stringify(l.images || {}).includes(`"${key}`)).map((l) => l.name);
      if (used.length) return json(res, 409, { error: `Still in use on ${used.join(', ')} — take it off there first.` });
      const n = removeUpload(key);
      return json(res, 200, { ok: true, files: n });
    }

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
