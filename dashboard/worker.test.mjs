/* Exercises the Worker's whole HTTP surface against fakes for every binding — KV, R2, the
   site's listings.json and the GitHub contents API — so the routing, the auth, the validation
   and the shape of the commit Publish makes are all proved on this machine.

   What this does NOT prove: the real bindings. Images, R2, KV and a real GitHub token need a
   Cloudflare account, so the first deploy is where those are tested.
   Run:  node dashboard/worker.test.mjs   */
import worker from './worker.mjs';
import { readFileSync } from 'node:fs';

const kv = new Map();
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
  STATE: {
    get: async (k, t) => (kv.has(k) ? (t === 'json' ? JSON.parse(kv.get(k)) : kv.get(k)) : null),
    put: async (k, v) => kv.set(k, v),
  },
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
const post = (path, body, cookie) => call(path, { method: 'POST', headers: { 'content-type': 'application/json', ...(cookie ? { cookie } : {}) }, body: JSON.stringify(body) });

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
   included. baseListingsOf() drops those, because they are already in KV — counting them from
   both sources would show the agency two of each. */
const fromSite = listings.filter((l) => !l.createdInDashboard);
ok('reads the listings from the site', ls.listings.length === fromSite.length, `${ls.listings.length} vs ${fromSite.length}`);
ok('a dashboard-created listing is not counted twice', new Set(ls.listings.map((l) => l.slug)).size === ls.listings.length);
ok('offers the form its options', Array.isArray(ls.options.locations) && ls.options.locations.length > 0);

console.log('\nediting');
await post('/api/listing', { slug: ls.listings[0].slug, status: 'Edited on Cloudflare', nefarious: 'ignored' }, cookie);
const c1 = JSON.parse(kv.get('content.json'));
ok('writes the edit to KV', c1.listings[ls.listings[0].slug].status === 'Edited on Cloudflare');
ok('ignores a field it does not own', !('nefarious' in c1.listings[ls.listings[0].slug]));

console.log('\ncreating');
const made = await (await post('/api/listing/create', { name: 'Cloud Test Villas', priceNum: '9.5', location: 'karen', type: 'house' }, cookie)).json();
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
ok('publish refuses without a token', /GITHUB_REPO and GITHUB_TOKEN/.test((await (await post('/api/publish', {}, cookie)).json()).error || ''));
env.GITHUB_TOKEN = 'test-token';
const noCfg = await worker.fetch(new Request('https://d.test/api/listings'), { ...env, DASH_PASSWORD: '' });
ok('refuses to run unconfigured', noCfg.status === 503);

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
