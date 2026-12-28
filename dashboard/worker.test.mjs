/* Exercises the Worker's whole HTTP surface against fakes for every binding — D1 (real SQL, on
   node:sqlite, from the real migrations), R2, the
   site's listings.json and the GitHub contents API — so the routing, the auth, the validation
   and the shape of the commit Publish makes are all proved on this machine.

   What this does NOT prove: the real bindings. Images, R2, D1 and a real GitHub token need a
   Cloudflare account, so the first deploy is where those are tested.
   Run:  node dashboard/worker.test.mjs   */
import worker from './worker.mjs';
import { loadContent, saveContent, changeContent, putPhoto, uploadsManifest } from './store.mjs';
import { readFileSync, readdirSync } from 'node:fs';
import { attachPhoto, photoRecords, stableJson, cropPlan, SHAPES } from './core.mjs';
import { DatabaseSync } from 'node:sqlite';

/* D1's own surface over a real SQLite: prepare/bind/first/all/run, and batch as a transaction. */
const sql = new DatabaseSync(':memory:');
const migrations = new URL('./migrations/', import.meta.url);
for (const f of readdirSync(migrations).sort()) sql.exec(readFileSync(new URL(f, migrations), 'utf8'));
let writes = 0;
const stmt = (q, args = []) => {
  // D1 binds ?1 ?2 by position; node:sqlite wants them named
  const go = (m) => sql.prepare(q)[m](...(args.length ? [Object.fromEntries(args.map((a, i) => [`?${i + 1}`, a]))] : []));
  const run = () => { const r = go('run'); writes += Number(r.changes); return { success: true, meta: { changes: Number(r.changes) } }; };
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

  // the same listing, loaded twice, saved twice: the second must not wipe the first
  const p = await loadContent(db), q = await loadContent(db);
  p.added[2].status = 'landed first'; q.added[2].price = { ...q.added[2].price, label: 'KES 1' };
  ok('a save over someone else\'s is refused', await saveContent(db, p) === true && await saveContent(db, q) === false && (await loadContent(db)).added[2].status === 'landed first');
  let runs = 0;
  await changeContent(db, async (c) => {
    if (!runs++) { const other = await loadContent(db); other.added[2].address = 'changed meanwhile'; await saveContent(db, other); }
    c.added[2].price = { ...c.added[2].price, label: 'KES 1' };
  });
  const kept = (await loadContent(db)).added[2];
  ok('and is made again on top of theirs', runs === 2 && kept.address === 'changed meanwhile' && kept.price.label === 'KES 1' && kept.status === 'landed first', JSON.stringify([runs, kept.address, kept.price.label]));
  // a database that reports nothing changed when it did: the retry must find the work done, not do it again
  const vague = { ...db, batch: async (list) => (await db.batch(list)).map((r) => ({ ...r, meta: { changes: 0 } })) };
  const target = (await loadContent(db)).added[2].slug, shots = () => loadContent(db).then((c) => c.added[2].images.gallery || []), had = await shots();
  const put = await changeContent(vague, (c) => attachPhoto(c, target, 'vague-photo')).catch((e) => e.message);
  await changeContent(vague, (c) => { c.added.push({ slug: `vague-house-${c.added.length}`, name: 'Vague', images: {} }); }).catch(() => {});   // a new slug each time, as buildListing() gives
  const end = await loadContent(db);
  ok('a write reported as nothing is not made twice', !!put.gallery && (await shots()).length === had.length + 1 && end.added.filter((l) => l.name === 'Vague').length === 1, JSON.stringify([put, end.added.filter((l) => l.name === 'Vague').length]).slice(0, 160));
  end.added = end.added.filter((l) => l.name !== 'Vague'); end.added[2].images = { ...end.added[2].images, gallery: had }; await saveContent(db, end);

  const base = listings.find((l) => !l.createdInDashboard).slug;
  const e1 = await loadContent(db), e2 = await loadContent(db);
  delete e1.listings[base]; delete e2.listings[base]; await saveContent(db, e1);
  const f1 = await loadContent(db), f2 = await loadContent(db);
  f1.listings[base] = { status: 'one' }; f2.listings[base] = { status: 'two' };
  ok('two first edits of a hand-authored listing do not wipe each other either', await saveContent(db, f1) === true && await saveContent(db, f2) === false && (await loadContent(db)).listings[base].status === 'one');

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
  const on = (await loadContent(db)).added[5].slug;
  const send = async (name, W, H, change = (c) => c, { listing = on, form = '2' } = {}) => {
    const fd = new FormData();
    fd.append('key', name); fd.append('file', new File([`image/jpeg ${W}x${H}`], `${name}.jpg`, { type: 'image/jpeg' }));
    fd.append('w', W); fd.append('h', H);
    for (const c of cropPlan(W, H).map(change).filter(Boolean)) fd.append(`crop:${c.name}`, new File([`${c.format} ${c.w}x${c.h}`], 'x'));
    return (await call(`/api/photo${listing ? `?listing=${listing}` : ''}`, { method: 'POST', headers: { cookie, 'x-dash-form': form }, body: fd })).json();
  };
  const photosOn = async (slug) => { const c = await loadContent(db); return (c.added.find((l) => l.slug === slug) || c.listings[slug]).images; };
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
  ok('the page is sent the photograph as the listings view would send it', JSON.stringify(a.photos) === JSON.stringify((await (await call('/api/listings', { headers: { cookie } })).json()).photos.filter((p) => a.photos.some((q) => q.key === p.key))) && a.photos.length === 3, JSON.stringify(a.photos));

  console.log('\nphotographs go straight onto their listing');
  const g = (await photosOn(on)).gallery;
  ok('each one joined the gallery, in order, with no save after it', ['from-browser-g', 'tiny-g', 'wrong-g', 'png-g', 'short-g'].join() === g.slice(-5).join(), g.slice(-5).join());
  const born = await (await post('/api/listing/create', { name: 'Photo Test House', priceNum: '9' }, cookie)).json();
  const first = await send('first', 4000, 3000, undefined, { listing: born.slug });
  await send('second', 4000, 3000, undefined, { listing: born.slug });
  ok('the first is the main photo, the next joins the gallery', first.images.cover === 'first' && JSON.stringify(await photosOn(born.slug)) === JSON.stringify({ cover: 'first', gallery: ['second-g'] }), JSON.stringify(await photosOn(born.slug)));
  const hand = listings.find((l) => !l.createdInDashboard && (l.images.gallery || []).length);
  await send('onto-hand', 4000, 3000, undefined, { listing: hand.slug });
  const h = await photosOn(hand.slug);
  ok('a hand-authored listing keeps its own and gains the new one', h.cover === hand.images.cover && h.gallery.join() === [...hand.images.gallery, 'onto-hand-g'].join(), JSON.stringify(h));

  // a Save made before the photograph landed, arriving after it
  await post('/api/listing', { slug: born.slug, images: { cover: 'second-g', gallery: ['first'] }, seen: ['first', 'second-g'] }, cookie);
  await send('late', 4000, 3000, undefined, { listing: born.slug });
  await post('/api/listing', { slug: born.slug, images: { cover: 'second-g', gallery: [] }, seen: ['first', 'second-g'] }, cookie);
  ok('one that landed meanwhile stays; the one he took off goes', JSON.stringify(await photosOn(born.slug)) === JSON.stringify({ cover: 'second-g', gallery: ['late-g'] }), JSON.stringify(await photosOn(born.slug)));
  await post('/api/listing', { slug: born.slug, alt: { 'late-g': 'The kitchen' } }, cookie);
  await post('/api/listing', { slug: born.slug, alt: { 'second-g': 'The front' } }, cookie);
  ok('describing one photograph keeps the words on the others', JSON.stringify((await loadContent(db)).added.find((l) => l.slug === born.slug).alt) === JSON.stringify({ 'late-g': 'The kitchen', 'second-g': 'The front' }));

  const stored = r2.size;
  ok('an out-of-date page is told to refresh', /refresh/i.test((await send('old', 4000, 3000, undefined, { form: '1' })).error) && /refresh/i.test((await send('old', 4000, 3000, undefined, { listing: '' })).error) && r2.size === stored);
  ok('a listing that has gone says so', /no longer here/.test((await send('nowhere', 4000, 3000, undefined, { listing: 'not-a-listing' })).error));

  ok('one still on a listing cannot be deleted', (await post('/api/photo/delete', { key: 'from-browser' }, cookie)).status === 409);
  await post('/api/listing', { slug: on, images: { ...(await photosOn(on)), gallery: g.filter((k) => k !== 'from-browser-g') }, seen: g }, cookie);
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
