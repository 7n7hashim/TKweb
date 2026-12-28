/* Exercises the Worker's whole HTTP surface against fakes for every binding — D1 (real SQL, on
   node:sqlite, from the real migrations), R2, the
   site's listings.json and the GitHub contents API — so the routing, the auth, the validation
   and the shape of the commit Publish makes are all proved on this machine.

   What this does NOT prove: the real bindings. Images, R2, D1 and a real GitHub token need a
   Cloudflare account, so the first deploy is where those are tested.
   Run:  node dashboard/worker.test.mjs   */
import worker from './worker.mjs';
import { loadContent, saveContent, putPhoto, uploadsManifest } from './store.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { photoRecords, stableJson, cropPlan, SHAPES } from './core.mjs';
import { DatabaseSync } from 'node:sqlite';

/* D1's own surface over a real SQLite: prepare/bind/first/all/run, and batch as a transaction. */
const sql = new DatabaseSync(':memory:');
const migrations = new URL('./migrations/', import.meta.url);
for (const f of readdirSync(migrations).sort()) sql.exec(readFileSync(new URL(f, migrations), 'utf8'));
let writes = 0;
const stmt = (q, args = []) => {
  // D1 binds ?1 ?2 by position; node:sqlite wants them named
  const go = (m) => sql.prepare(q)[m](...(args.length ? [Object.fromEntries(args.map((a, i) => [`?${i + 1}`, a]))] : []));
  const run = () => { const r = go('run'); writes += Number(r.changes); return { success: true }; };
  return { bind: (...a) => stmt(q, a), first: async () => go('get') ?? null, all: async () => ({ results: go('all') }), run: async () => run(), run_: run };
};
const db = {
  prepare: (q) => stmt(q),
  batch: async (list) => {
    sql.exec('BEGIN');
    try { const r = list.map((x) => x.run_()); sql.exec('COMMIT'); return r; } catch (e) { sql.exec('ROLLBACK'); throw e; }
  },
};
const r2 = new Map();
const commits = [];
const listings = JSON.parse(readFileSync(new URL('../listings.json', import.meta.url), 'utf8'));

const env = {
  DASH_PASSWORD: 'pitch2026',
  SESSION_SECRET: 'a-long-test-secret',
  SITE_URL: 'https://site.test',
  PUBLIC_MEDIA_BASE: 'https://media.test/photos',
  GITHUB_REPO: 'owner/repo',
  GITHUB_BRANCH: 'main',
  GITHUB_TOKEN: 'test-token',
  STATS: db,
  MEDIA: { put: async (k, v) => r2.set(k, v), delete: async (ks) => [].concat(ks).forEach((k) => r2.delete(k)) },
};

// fake the network: listings.json from "the site", and the GitHub contents API
globalThis.fetch = async (url, init = {}) => {
  const u = String(url);
  if (u.endsWith('/listings.json')) return new Response(JSON.stringify(listings), { status: 200 });
  if (u.includes('api.github.com')) {
    if ((init.method || 'GET') === 'GET') return new Response('{}', { status: 404 });  // new file
    commits.push({ url: u, body: JSON.parse(init.body), auth: init.headers.authorization });
    return new Response(JSON.stringify({ commit: { sha: 'abc123' } }), { status: 200 });
  }
  throw new Error('unexpected fetch ' + u);
};

let pass = 0, fail = 0;
const ok = (n, c, x = '') => { if (c) { pass++; console.log('  ok   ' + n); } else { fail++; console.log(`  FAIL ${n}${x ? ' — ' + x : ''}`); } };
const call = (path, opts = {}) => worker.fetch(new Request('https://d.test' + path, opts), env);
const post = (path, body, cookie) => call(path, { method: 'POST', headers: { 'content-type': 'application/json', 'x-dash-form': '2', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });

console.log('\nauth');
ok('unauthenticated api is refused', (await call('/api/listings')).status === 401);
const bad = await post('/api/login', { password: 'wrong' });
ok('a wrong password is refused', bad.status === 401);
const login = await post('/api/login', { password: 'pitch2026' });
ok('the right password signs in', login.status === 200);
const cookie = /dash=([^;]+)/.exec(login.headers.get('set-cookie'))[0];
ok('the cookie is HttpOnly, Secure and SameSite', /HttpOnly/.test(login.headers.get('set-cookie')) && /Secure/.test(login.headers.get('set-cookie')) && /SameSite=Strict/.test(login.headers.get('set-cookie')));
ok('a forged cookie is refused', (await call('/api/listings', { headers: { cookie: 'dash=999999999999.ZZZZ' } })).status === 401);

console.log('\nreading what is live');
const ls = await (await call('/api/listings', { headers: { cookie } })).json();
/* listings.json is everything the site was last built with, the dashboard's own creations
   included. baseListingsOf() drops those, because they are already in D1 — counting them from
   both sources would show the agency two of each. */
const fromSite = listings.filter((l) => !l.createdInDashboard);
ok('reads the listings from the site', ls.listings.length === fromSite.length, `${ls.listings.length} vs ${fromSite.length}`);
ok('a dashboard-created listing is not counted twice', new Set(ls.listings.map((l) => l.slug)).size === ls.listings.length);
ok('View on the site points at the website, not the dashboard', ls.listings.every((l) => l.url === `https://site.test/listing-${l.slug}.html`));
ok('offers the form its options', Array.isArray(ls.options.locations) && ls.options.locations.length > 0);

console.log('\nediting');
await post('/api/listing', { slug: ls.listings[0].slug, status: 'Edited on Cloudflare', nefarious: 'ignored' }, cookie);
const c1 = await loadContent(db);
ok('writes the edit to the database', c1.listings[ls.listings[0].slug].status === 'Edited on Cloudflare');
ok('ignores a field it does not own', !('nefarious' in c1.listings[ls.listings[0].slug]));

const stale = await call('/api/listing', { method: 'POST', headers: { cookie }, body: JSON.stringify({ slug: ls.listings[0].slug, status: 'From an old tab' }) });
ok('a save from an outdated page is refused', stale.status === 409 && /refresh/i.test((await stale.json()).error)
  && (await loadContent(db)).listings[ls.listings[0].slug].status === 'Edited on Cloudflare');

console.log('\ncreating');
const made = await (await post('/api/listing/create', { name: 'Cloud Test Villas', priceNum: '9.5', location: 'karen', type: 'house' }, cookie)).json();
ok('a listing not published yet has no link', (await (await call('/api/listings', { headers: { cookie } })).json()).listings.find((l) => l.slug === made.slug).url === null);
ok('creates a listing', made.ok && made.slug === 'cloud-test-villas', JSON.stringify(made).slice(0, 120));
const ls2 = await (await call('/api/listings', { headers: { cookie } })).json();
ok('the new one is listed as a draft', ls2.listings.find((l) => l.slug === 'cloud-test-villas')?.draft === true);
ok('and is marked as ours', ls2.listings.find((l) => l.slug === 'cloud-test-villas')?.mine === true);
const nope = await (await post('/api/listing/create', { name: '', priceNum: '1' }, cookie)).json();
ok('still refuses a blank name', /name/i.test(nope.error || ''), JSON.stringify(nope));

console.log('\nhiding and deleting');
await post('/api/listing/visibility', { slug: ls.listings[0].slug, hidden: true }, cookie);
const ls3 = await (await call('/api/listings', { headers: { cookie } })).json();
ok('a hidden listing drops out', !ls3.listings.some((l) => l.slug === ls.listings[0].slug));
const delBase = await (await post('/api/listing/delete', { slug: ls.listings[1].slug }, cookie)).json();
ok('refuses to delete a hand-authored listing', /only be hidden/.test(delBase.error || ''));
ok('deletes one of its own', (await (await post('/api/listing/delete', { slug: 'cloud-test-villas' }, cookie)).json()).ok === true);

console.log('\nstorage');
{
  // the real content.json and manifest go in and come out the same
  const real = JSON.parse(readFileSync(new URL('../scripts/content.json', import.meta.url), 'utf8'));
  const man = JSON.parse(readFileSync(new URL('../brand_assets/uploads/manifest.json', import.meta.url), 'utf8'));
  sql.exec('DELETE FROM content');
  const c = await loadContent(db);
  Object.assign(c, { listings: real.listings, added: real.added, removed: real.removed });
  await saveContent(db, c);
  ok('content.json round-trips byte for byte', stableJson(await loadContent(db)) === stableJson(real));
  for (const [k, rec] of Object.entries(photoRecords(man))) await putPhoto(db, k, rec);
  ok('the photo library round-trips byte for byte', stableJson(await uploadsManifest(db)) === stableJson(man));

  const slug = real.added[3].slug;
  writes = 0;
  await post('/api/listing', { slug, status: 'One row' }, cookie);
  ok('a save writes one row', writes === 1, String(writes));
  ok('and keeps the order of the listings', (await loadContent(db)).added.map((l) => l.slug).join() === real.added.map((l) => l.slug).join());
  writes = 0;
  await saveContent(db, await loadContent(db));
  ok('saving nothing writes nothing', writes === 0);

  const one = await loadContent(db), two = await loadContent(db);
  one.added[0].status = 'first person'; two.added[1].status = 'second person';
  await saveContent(db, one); await saveContent(db, two);
  const both = await loadContent(db);
  ok('two people editing two listings both keep their work', both.added[0].status === 'first person' && both.added[1].status === 'second person');

  const x = await loadContent(db), y = await loadContent(db);
  x.added.push({ slug: 'same', name: 'X' }); y.added.push({ slug: 'same', name: 'Y' });
  await saveContent(db, x);
  ok('a clashing new listing is refused, not overwritten', await saveContent(db, y).then(() => false, () => true)
    && (await loadContent(db)).added.find((l) => l.slug === 'same').name === 'X');

  const key = Object.keys(photoRecords(man))[0];
  const used = await post('/api/photo/delete', { key: real.added[0].images.cover }, cookie);
  ok('a photograph in use cannot be deleted', used.status === 409);
  await putPhoto(db, 'spare', { spare: { widths: [640], w: 640, h: 427, base: 'https://m.test' } });
  ok('a spare one can', (await (await post('/api/photo/delete', { key: 'spare' }, cookie)).json()).ok === true && !('spare' in await uploadsManifest(db)) && key in await uploadsManifest(db));

  const down = await worker.fetch(new Request('https://d.test/api/listings', { headers: { cookie } }),
    { ...env, STATS: { prepare: () => { throw new Error('D1_ERROR: daily limit exceeded'); } } });
  const said = (await down.json()).error;
  ok('a storage failure is said in plain words', down.status === 500 && !/D1|limit/.test(said), said);
}

console.log('\nphotographs resized by the browser');
{
  // a crop here is its own description, "image/webp 640x427", which the fake info() reads back
  let resizes = 0;
  env.IMAGES = {
    info: async (b) => { const m = /^(\S+) (\d+)x(\d+)/.exec(new TextDecoder().decode(b)); return { format: m[1], width: +m[2], height: +m[3] }; },
    input: () => { resizes++; const o = { transform: () => o, output: async () => ({ image: () => 'made by cloudflare' }) }; return o; },
  };
  const send = async (name, W, H, change = (c) => c) => {
    const fd = new FormData();
    fd.append('key', name); fd.append('file', new File([`image/jpeg ${W}x${H}`], `${name}.jpg`, { type: 'image/jpeg' }));
    fd.append('w', W); fd.append('h', H);
    for (const c of cropPlan(W, H).map(change).filter(Boolean)) fd.append(`crop:${c.name}`, new File([`${c.format} ${c.w}x${c.h}`], 'x'));
    return (await call('/api/photo', { method: 'POST', headers: { cookie }, body: fd })).json();
  };
  const a = await send('from-browser', 4000, 3000);
  ok('uses the browser\'s sizes and no Cloudflare resizes', a.resizedBy === 'browser' && resizes === 0, JSON.stringify(a));
  const man = await uploadsManifest(db);
  ok('records every size, and that there is no AVIF', man['from-browser'].widths.join() === '640,1080,1600' && man['from-browser'].avif === false && man['from-browser'].h === 1067
    && man['from-browser-g'].w === 1080 && man['from-browser-p'].h === 1000 && man['from-browser-og'].file === 'from-browser-og.jpg');
  ok('every file the manifest names was stored', Object.entries(man).filter(([k]) => k.startsWith('from-browser')).every(([k, v]) => v.file ? r2.has(v.file) : v.widths.every((w) => r2.has(`${k}-${w}.webp`))));
  ok('a small photograph is not upscaled', (await send('tiny', 500, 400)).written.join() === 'tiny-500,tiny-g-470,tiny-p-320');
  resizes = 0;
  ok('a wrong size is not trusted: Cloudflare takes over', (await send('wrong', 4000, 3000, (c) => (c.name === 'gallery-640' ? { ...c, w: 641 } : c))).resizedBy === 'cloudflare' && resizes > 0);
  ok('nor a PNG called WebP', (await send('png', 4000, 3000, (c) => ({ ...c, format: 'image/png' }))).resizedBy === 'cloudflare');
  ok('nor a missing size', (await send('short', 4000, 3000, (c) => (c.name === 'og' ? null : c))).resizedBy === 'cloudflare');
  ok('the form is told the shapes', JSON.stringify((await (await call('/api/listings', { headers: { cookie } })).json()).options.shapes) === JSON.stringify(SHAPES));
  await post('/api/photo/delete', { key: 'from-browser' }, cookie);
  ok('deleting removes every file', ![...r2.keys()].some((k) => k.includes('from-browser')));
}

console.log('\npublish');
const pub = await (await post('/api/publish', {}, cookie)).json();
ok('publish succeeds', pub.ok === true, JSON.stringify(pub).slice(0, 200));
ok('commits exactly two files', commits.length === 2, String(commits.length));
ok('commits the edit layer', commits.some((c) => c.url.includes('content.json')));
ok('commits the uploads manifest', commits.some((c) => c.url.includes('manifest.json')));
ok('commits no photographs', !commits.some((c) => /\.(webp|avif|jpg)$/.test(c.url)));
ok('sends the token as a bearer', commits[0].auth === 'Bearer test-token');
ok('targets the right branch', commits.every((c) => c.body.branch === 'main'));
ok('the payload is valid base64', commits.every((c) => { try { return !!atob(c.body.content); } catch { return false; } }));
ok('the committed content round-trips as JSON', (() => { try { JSON.parse(atob(commits[0].body.content)); return true; } catch { return false; } })());
ok('the commit message says where it came from', /dashboard/i.test(commits[0].body.message), commits[0].body.message);

console.log('\nguards');
const noTok = await (await post('/api/publish', {}, cookie).then((r) => r)).json().catch(() => ({}));
env.GITHUB_TOKEN = '';
ok('publish refuses without a token', /not switched on/.test((await (await post('/api/publish', {}, cookie)).json()).error || ''));
env.GITHUB_TOKEN = 'test-token';
const noCfg = await worker.fetch(new Request('https://d.test/api/listings'), { ...env, DASH_PASSWORD: '' });
ok('refuses to run unconfigured', noCfg.status === 503);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
