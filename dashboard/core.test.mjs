/* Tests for the rules both runtimes share. These are the parts of the Cloudflare dashboard that
   can be proved on this machine: the listing factory, the slug rules, and the stateless session
   cookie the Worker depends on (the Node server keeps sessions in memory, so this code path is
   exercised nowhere else). The bindings themselves — Images, R2, KV, the GitHub commit — need a
   Cloudflare account and are not covered here.
   Run:  node dashboard/core.test.mjs   */
import { existsSync, readFileSync } from 'node:fs';

import { FORM_VERSION, describe, saveEdit, attachPhoto, keepUnseen, photoKey, freeKey, cleanAlso, cleanStage, cleanFurnished, cleanLocation, cleanPosition, rankOf, byPosition, newestFirst, cleanTitle, EDITABLE, OWNED_BY_APPLY, cleanUnits, cleanAmenities, overrideFields, applyEdit, editorFields, buildListing, normalisePrice, slugify, signSession, verifySession, sameSecret, SHAPES, TYPES, LOCATION_KEYS, photoRecords, photoOf, stableJson} from './core.mjs';

// The five buckets the properties-page filter offers — TYPE_FILTERS in scripts/build-pages.mjs.
const FILTER_BUCKETS = ['apartment', 'house', 'penthouse', 'office', 'land'];

let pass = 0, fail = 0;
const ok = (name, cond, extra = '') => {
  if (cond) { pass++; console.log(`  ok   ${name}`); }
  else { fail++; console.log(`  FAIL ${name}${extra ? ' — ' + extra : ''}`); }
};
const throws = async (name, fn, re) => {
  try { await fn(); fail++; console.log(`  FAIL ${name} — it did not throw`); }
  catch (e) { ok(name, re.test(e.message), e.message); }
};

console.log('\nslugs');
ok('lowercases and hyphenates', slugify('Ivy Myst Residence') === 'ivy-myst-residence');
ok('strips punctuation', slugify('Half acre — Karen!') === 'half-acre-karen');
ok('no leading or trailing hyphen', slugify('  ...Karen...  ') === 'karen');
ok('caps the length', slugify('a'.repeat(200)).length <= 60);

console.log('\nthe listing factory');
const base = { name: 'Garden Court', priceNum: '12.5', location: 'karen', type: 'house' };
const l = buildListing(base, []);
ok('fills every field the generator reads', ['slug', 'kind', 'name', 'purpose', 'type', 'category', 'location',
  'address', 'status', 'featured', 'ref', 'intro', 'headline', 'about', 'price', 'beds', 'baths',
  'area', 'areaUnit', 'facts', 'nearby', 'images', 'alt'].every((k) => l[k] !== undefined));
ok('headline has two parts', Array.isArray(l.headline) && l.headline.length === 2 && l.headline.every(Boolean), JSON.stringify(l.headline));
ok('facts has exactly three figures', l.facts.length === 3);
ok('starts as a draft', l.createdInDashboard === true && l.images.cover === null);
ok('writes a price label when none is given', l.price.label === 'KES 12.5M', l.price.label);

const rent = buildListing({ ...base, purpose: 'rent', priceNum: '250', priceUnit: 'K' }, []);
ok('a rental says so in the label', rent.price.label === 'KES 250K a month', rent.price.label);
ok('a rental keeps its unit', rent.price.unit === 'K');

const land = buildListing({ name: 'Plot in Karen', priceNum: '35', type: 'land', beds: '', baths: '' }, []);
ok('land gets no bedroom figure', land.facts[0][2] !== 'bedrooms', JSON.stringify(land.facts));
ok('land is categorised as land', land.category === 'land');
/* A figure nobody typed is stored BLANK, not '0' and not '—'. Those are truthy, so the
   generator's `l.beds ? …` guards used to let them through and the site printed them: a card
   reading "0 BR bedrooms", JSON-LD claiming the flat had none, the buyer's guide offering
   "0 beds in Kilimani". maxBeds() in build-pages.mjs falls back to 0 on a blank, so the
   bedrooms filter still works — that is what the old '0' was there for. */
ok('a blank bedroom count stays blank', land.beds === '', JSON.stringify(land.beds));
ok('a blank bathroom count stays blank', land.baths === '', JSON.stringify(land.baths));
ok('a blank area stays blank', land.area === '', JSON.stringify(land.area));
ok('a zero typed into the box is treated as blank',
  buildListing({ ...base, beds: '0', baths: '0' }, []).beds === '', JSON.stringify(buildListing({ ...base, beds: '0' }, []).beds));
ok('a real figure survives', buildListing({ ...base, beds: '2', baths: '1', area: '95' }, []).beds === '2');
ok('a blank figure says so on the strip',
  land.facts[0][2].endsWith('on request'), JSON.stringify(land.facts[0]));
ok('a given figure prints plainly',
  JSON.stringify(buildListing({ ...base, beds: '2', baths: '1', area: '95' }, []).facts[0]) === JSON.stringify(['2', 'BR', 'bedrooms']),
  JSON.stringify(buildListing({ ...base, beds: '2' }, []).facts[0]));
ok('one bathroom is singular',
  buildListing({ ...base, baths: '1' }, []).facts[1][2] === 'bathroom');

const dev = buildListing({ ...base, kind: 'development' }, []);
ok('a development gets units and amenities', Array.isArray(dev.units) && Array.isArray(dev.amenities));
ok('a development price is a "from" price', dev.price.from === true);
ok('a development uses the plural type', dev.type === TYPES.house.plural, dev.type);

ok('avoids a slug collision', buildListing(base, ['garden-court']).slug === 'garden-court-2');
ok('avoids it twice', buildListing(base, ['garden-court', 'garden-court-2']).slug === 'garden-court-3');
ok('falls back on an unknown location', buildListing({ ...base, location: 'atlantis' }, []).location === 'westlands');
ok('falls back on an unknown type', buildListing({ ...base, type: 'castle' }, []).type === TYPES.apartment.label);

await throws('refuses a blank name', () => buildListing({ priceNum: '5' }, []), /name/i);
await throws('refuses a nameless slug', () => buildListing({ name: '!!!', priceNum: '5' }, []), /letters|name/i);
await throws('refuses a missing price', () => buildListing({ name: 'X' }, []), /price/i);
await throws('refuses a zero price', () => buildListing({ name: 'X', priceNum: '0' }, []), /price/i);
await throws('refuses a non-numeric price', () => buildListing({ name: 'X', priceNum: 'cheap' }, []), /price/i);

console.log('\nimage shapes match the site pipeline');
ok('cover is 3:2', Math.abs(SHAPES.cover.ratio - 3 / 2) < 1e-9);
ok('gallery is 1080:920', Math.abs(SHAPES.gallery.ratio - 1080 / 920) < 1e-9);
ok('portrait is 4:5', Math.abs(SHAPES.portrait.ratio - 4 / 5) < 1e-9);
ok('gallery outputs carry the -g suffix', SHAPES.gallery.suffix === '-g');

console.log('\nprices a client actually types (the box asks for millions)');
const P = (n, u) => normalisePrice(n, u);
ok('18.2 stays 18.2M', P('18.2', 'M').num === '18.2' && P('18.2', 'M').unit === 'M');
ok('13800000 becomes 13.8M', P('13800000', 'M').num === '13.8' && P('13800000', 'M').unit === 'M');
ok('4000000 becomes 4M', P('4000000', 'M').num === '4' && P('4000000', 'M').unit === 'M');
ok('250000 becomes 250K', P('250000', 'M').num === '250' && P('250000', 'M').unit === 'K');
ok('850 with K stays 850K', P('850', 'K').num === '850' && P('850', 'K').unit === 'K');
ok('commas are tolerated', P('13,800,000', 'M').num === '13.8');
ok('"KES 9.5M" is tolerated', P('KES 9.5M', 'M').num === '9.5');
ok('zero is refused', P('0', 'M') === null);
ok('words are refused', P('cheap', 'M') === null);

console.log('\na listing built from one pasted advert');
const advert = [
  'MODERN LUXURY APARTMENTS FOR SALE - SYOKIMAU',
  '',
  'Available Units & Prices:',
  '- Studio (34 sqm) - KES 4M',
  '- 2 Bedroom (97 sqm) - KES 7.8M',
].join('\n');
const built = buildListing({ name: 'Gemini', location: 'syokimau', priceNum: '13800000', priceLabel: '13800000', intro: advert }, []);
ok('the price reads as millions', built.price.num === '13.8' && built.price.unit === 'M');
ok('a digits-only label is replaced', built.price.label === 'KES 13.8M');
ok('the lead is the first line only', built.intro === 'MODERN LUXURY APARTMENTS FOR SALE - SYOKIMAU');
ok('the rest become separate paragraphs', built.about.length === 3);
ok('the lead is not repeated in the body', !built.about.includes(built.intro));
ok('blank lines are dropped', built.about.every((x) => x.trim().length > 0));
const littered = buildListing({ name: 'Littered', priceNum: '7', intro: 'Lead line\n-\n- A real line\n***\n—\n- Another' }, []);
ok('stray bullets and separators are dropped', littered.about.length === 2
  && littered.about[0] === '- A real line' && littered.about[1] === '- Another');
const short = buildListing({ name: 'One Liner', priceNum: '7', intro: 'A flat.' }, []);
ok('a one-line description leaves an empty body', short.intro === 'A flat.' && short.about.length === 0);
const none = buildListing({ name: 'No Words', priceNum: '7' }, []);
ok('no description still gets a lead', /for sale in westlands/.test(none.intro) && none.price.label === 'KES 7M');

console.log('\nletting term');
const sale = buildListing({ name: 'A Sale', priceNum: '9' }, []);
ok('a sale carries no term', sale.term === undefined && sale.status === 'For sale');
const longLet = buildListing({ name: 'A Let', purpose: 'rent', priceNum: '85', priceUnit: 'K' }, []);
ok('a let defaults to long term', longLet.term === 'long' && longLet.status === 'To let');
const bnb = buildListing({ name: 'A Stay', purpose: 'rent', term: 'short', priceNum: '6', priceUnit: 'K' }, []);
ok('a short let is marked short', bnb.term === 'short');
ok('a short let says so in its status', bnb.status === 'Short-term let');
ok('a given status still wins', buildListing({ name: 'S', purpose: 'rent', term: 'short', status: 'Available now', priceNum: '6', priceUnit: 'K' }, []).status === 'Available now');
ok('junk in term falls back to long', buildListing({ name: 'J', purpose: 'rent', term: 'weekly', priceNum: '6', priceUnit: 'K' }, []).term === 'long');

console.log('\nsessions (the Worker path — no shared memory between isolates)');
const SECRET = 'a-long-random-secret-for-the-test';
const token = await signSession(SECRET);
ok('a fresh token verifies', await verifySession(SECRET, token));
ok('a different secret does not', !(await verifySession('another-secret', token)));
ok('a tampered signature does not', !(await verifySession(SECRET, token.slice(0, -1) + (token.slice(-1) === 'a' ? 'b' : 'a'))));
ok('a tampered expiry does not', !(await verifySession(SECRET, `${Date.now() + 9e9}.${token.split('.')[1]}`)));
ok('an expired token does not', !(await verifySession(SECRET, await signSession(SECRET, -10))));
ok('junk does not', !(await verifySession(SECRET, 'nonsense')));
ok('an empty cookie does not', !(await verifySession(SECRET, '')));
ok('undefined does not', !(await verifySession(SECRET, undefined)));

console.log('\npassword comparison');
ok('equal matches', sameSecret('hunter2', 'hunter2'));
ok('different does not', !sameSecret('hunter2', 'hunter3'));
ok('a prefix does not', !sameSecret('hunter', 'hunter2'));
ok('empty vs non-empty does not', !sameSecret('', 'x'));

/* ---------- the dashboard's type list vs the website's filter ----------
   TYPES is the long list the client picks from; typeKey() in scripts/build-pages.mjs folds each
   printed label into one of five filter buckets by matching words. The two live in different
   files on purpose (build-pages.mjs must not import from dashboard/ — .vercelignore drops the
   whole folder from the deploy), so nothing but this test stops them drifting. A label with no
   word for typeKey to catch filters as an apartment, silently: a villa would be unfindable
   under "Houses & villas" and would turn up under "Apartments" instead.
   Rather than copy the regexes, read them out of the generator and replay them in order. */
const gen = readFileSync(new URL('../scripts/build-pages.mjs', import.meta.url), 'utf8');
const body = gen.slice(gen.indexOf('const typeKey = (l) => {'));
const rules = [...body.slice(0, body.indexOf('\n};')).matchAll(/if \((\/.+?\/)\.test\(t\)\) return '(\w+)';/g)]
  .map(([, re, bucket]) => [new RegExp(re.slice(1, -1)), bucket]);
ok('read typeKey out of the generator', rules.length === 4, `${rules.length} rules`);
const typeKey = (label) => (rules.find(([re]) => re.test(label.toLowerCase())) || [, 'apartment'])[1];

for (const [key, t] of Object.entries(TYPES)) {
  ok(`"${t.label}" filters as ${t.bucket}`, typeKey(t.label) === t.bucket, typeKey(t.label));
  ok(`"${t.plural}" filters as ${t.bucket}`, typeKey(t.plural) === t.bucket, typeKey(t.plural));
  ok(`${key} declares a real bucket`, FILTER_BUCKETS.includes(t.bucket), t.bucket);
}
// "Warehouse" and "Townhouse" both contain "house" — the commercial rule has to run first.
ok('warehouse is not filed as a house', typeKey('Warehouses') === 'office');
ok('townhouse is', typeKey('Townhouses') === 'house');

/* The form cannot offer an area the site has no filter for: buildListing falls back to
   westlands, so the listing would be quietly filed in the wrong place. */
const siteLocations = Object.keys((await import('../scripts/site-data.mjs')).LOCATIONS);
for (const k of LOCATION_KEYS) ok(`${k} is a real location`, siteLocations.includes(k));
ok('every site location can be chosen', siteLocations.every((k) => LOCATION_KEYS.includes(k)),
  siteLocations.filter((k) => !LOCATION_KEYS.includes(k)).join(', ') || 'none missing');

/* ---------- grouping the uploads manifest by photograph ----------
   This is what lets one upload write a KV record nothing else touches. Get the grouping wrong
   and a photograph's crops scatter across records, so deleting it leaves orphans in the
   manifest and the generator throws on a name with no file behind it. */
const flat = {
  'villa-1': { widths: [640], w: 640, h: 427 },
  'villa-1-g': { widths: [640], w: 640, h: 545 },
  'villa-1-p': { widths: [480], w: 480, h: 600 },
  'villa-1-og': { file: 'villa-1-og.jpg', w: 1200, h: 630 },
  'villa-2': { widths: [640], w: 640, h: 427 },
  'villa-2-g': { widths: [640], w: 640, h: 545 },
};
const recs = photoRecords(flat);
ok('one record per photograph', Object.keys(recs).length === 2, Object.keys(recs).join(', '));
ok('a photograph keeps all four of its entries', Object.keys(recs['villa-1']).length === 4);
ok('the share card goes with its photograph', 'villa-1-og' in recs['villa-1']);
ok('the gallery crop goes with its photograph', 'villa-2-g' in recs['villa-2']);
ok('nothing is lost', Object.assign({}, ...Object.values(recs)) && Object.keys(Object.assign({}, ...Object.values(recs))).length === Object.keys(flat).length);
ok('flattening round-trips', JSON.stringify(Object.assign({}, ...Object.values(recs))) === JSON.stringify(flat));

/* A photograph whose own name ends in -g or -p must keep its own record rather than being
   filed under a shorter name that happens to exist. */
const tricky = { 'holiday': { widths: [640] }, 'holiday-g': { widths: [640] }, 'rooftop-p': { widths: [480] } };
ok('a real -g crop is filed under its cover', photoOf('holiday-g', tricky) === 'holiday');
ok('a photograph named -p keeps itself', photoOf('rooftop-p', tricky) === 'rooftop-p', photoOf('rooftop-p', tricky));
ok('a cover is its own photograph', photoOf('holiday', tricky) === 'holiday');

/* The client's real manifest, as committed — the case this was written for. */
const real = JSON.parse(readFileSync(new URL('../brand_assets/uploads/manifest.json', import.meta.url), 'utf8'));
const realRecs = photoRecords(real);
ok('the live manifest groups without loss',
  // compared in stable key order: grouping by photograph reorders keys (e.g. 'x-1-g' vs 'x-10'),
  // and the committed file is written through stableJson anyway
  stableJson(Object.assign({}, ...Object.values(realRecs))) === stableJson(real),
  `${Object.keys(realRecs).length} photographs`);
ok('every live record has a cover entry',
  Object.entries(realRecs).every(([k, r]) => k in r),
  Object.entries(realRecs).filter(([k, r]) => !(k in r)).map(([k]) => k).join(', '));


/* ---------- the dashboard must not show the agency our plumbing ----------
   Publish used to print "<owner>/<repo> will rebuild on this push", so the client saw a GitHub
   account that is the developer's. The same went for failures: raw GitHub API errors went
   straight to the browser with the repo path and a docs.github.com link in them. These read
   worker.mjs as text because a test cannot import it — it needs a Workers runtime. */
const worker = readFileSync(new URL('./worker.mjs', import.meta.url), 'utf8');

// every step the publish panel renders, whole — the `out:` value may span lines and be a ternary
const outs = [...worker.matchAll(/steps\.push\(\{[\s\S]*?\}\);/g)].map((m) => m[0]);
ok('the publish panel renders at least the three steps', outs.length >= 3, `${outs.length} found`);
const leaky = outs.filter((o) => /\brepo\b|GITHUB_|github|\bbranch\b|workers\.dev|vercel/i.test(o));
ok('no publish step names the repo, branch or host', leaky.length === 0,
  leaky.map((o) => o.replace(/\s+/g, ' ').slice(0, 90)).join(' | '));

// the error boundary must not hand a raw GitHub message to the browser
ok('GitHub errors are rewritten before they reach the browser',
  /\/\^GitHub \\d\+\/\.test\(raw\)/.test(worker) && /console\.error\('publish failed:'/.test(worker),
  'the boundary at the bottom of fetch() should match /^GitHub \\d+/ and log it instead');

// commitFile still needs the prefix it branches on, so the rewrite must not have removed it
ok('the GitHub status prefix survives for internal control flow',
  /throw new Error\(`GitHub \$\{res\.status\}/.test(worker) && /GitHub 404/.test(worker),
  'commitFile() tests e.message for "GitHub 404" to allow a first-time file');

ok('the misconfiguration message does not name env vars to the client',
  !/throw new Error\('GITHUB_REPO and GITHUB_TOKEN/.test(worker),
  'that message is for the Worker log, not the agency');


/* ---------- a Publish that changed nothing must commit nothing ---------- */
{
  const a = { b: 1, a: { z: 1, y: 2 }, list: [{ q: 1, p: 2 }] };
  const b = { list: [{ p: 2, q: 1 }], a: { y: 2, z: 1 }, b: 1 };
  ok('key order cannot change the bytes', stableJson(a) === stableJson(b));
  ok('arrays keep their order', JSON.parse(stableJson({ x: [3, 1, 2] })).x.join(',') === '3,1,2');
  ok('it still ends in a newline', stableJson({ a: 1 }).endsWith('}\n'));
  ok('it round-trips the data untouched',
    JSON.stringify(JSON.parse(stableJson(a))) === JSON.stringify(JSON.parse(stableJson(b))));

  // the two files the dashboard commits are already stable, so the next Publish is a no-op
  for (const f of ['../scripts/content.json', '../brand_assets/uploads/manifest.json']) {
    const raw = readFileSync(new URL(f, import.meta.url), 'utf8');
    ok(`${f.split('/').pop()} is committed in stable order`, raw === stableJson(JSON.parse(raw)),
      'rewrite it with stableJson or the next Publish commits a pure reordering');
  }

  // both runtimes must serialise the same way, or they fight over the same files
  const w = readFileSync(new URL('./worker.mjs', import.meta.url), 'utf8');
  const n = readFileSync(new URL('./server.mjs', import.meta.url), 'utf8');
  ok('the Worker commits with stableJson',
    !/commitFile\([^)]*JSON\.stringify/s.test(w) && /stableJson\(c\)/.test(w) && /stableJson\(man\)/.test(w));
  ok('the Node server writes with stableJson', /writeJson = \(p, v\) => writeFileSync\(p, stableJson\(v\)\)/.test(n));
  ok('the Worker skips a commit whose bytes are already there', /return \{ unchanged: true \}/.test(w));

  /* THE NO-OP GUARD MUST COMPARE BASE64 TO BASE64. atob() yields one character per BYTE, so any
     non-ASCII character makes the decoded string longer than the one it came from and the guard
     reports "changed" for a file that is byte-identical. content.json carries the client's own
     emoji and dashes, so for a day every Publish wrote an empty commit and rebuilt the site,
     while the pure-ASCII manifest.json was skipped correctly — which is exactly what made it
     look as though the guard worked. */
  ok('the no-op guard compares base64 to base64, not atob() to the string',
    /=== toB64\(text\)\) return \{ unchanged: true \}/.test(w) && !/atob\(cur\.content/.test(w));

  {
    const toB64 = (x) => { const b = new TextEncoder().encode(x); let s = ''; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
    const withEmoji = '{\n "note": "📍 Kilimani – 68 m² café"\n}\n';
    ok('base64-to-base64 sees identical non-ASCII bytes as unchanged',
      toB64(withEmoji) === toB64(withEmoji));
    ok('atob-to-string would have missed it (the bug this replaced)',
      atob(toB64(withEmoji)) !== withEmoji);
    ok('base64-to-base64 still sees a real edit as changed',
      toB64(withEmoji) !== toB64(withEmoji.replace('Kilimani', 'Kileleshwa')));
    // and the file that actually bit us
    const live = readFileSync(new URL('../scripts/content.json', import.meta.url), 'utf8');
    ok('the live content.json is exactly the case the old guard failed on',
      [...live].some((ch) => ch.charCodeAt(0) > 127) && atob(toB64(live)) !== live
        && toB64(live) === toB64(live));
  }
}

/* ---------- unit types, amenities, and a save that must not wipe the write-up (2026-12-21) ---------- */
{
  const u = cleanUnits([
    { name: '2 bedroom, all en-suite', size: '1,335 sqft', price: '120,000' },
    { name: '3 bedroom + DSQ', size: '1,940 sqft', price: 'KES 150,000/month' },
    { name: 'Penthouse', price: '200K' },
    { name: '', price: '1' },
  ], 'rent');
  ok('a bare rent reads in thousands', u[0].price === 'KES 120K a month', u[0].price);
  ok('a pasted rent with commas and /month normalises', u[1].price === 'KES 150K a month', u[1].price);
  ok('a K suffix is honoured', u[2].price === 'KES 200K a month', u[2].price);
  ok('a row with no type is dropped', u.length === 3);
  ok('a sale price reads in millions', cleanUnits([{ name: 'x', price: '8.6' }], 'sale')[0].price === 'KES 8.6M');
  ok('a sale price in full shillings becomes M', cleanUnits([{ name: 'x', price: '8,600,000' }], 'sale')[0].price === 'KES 8.6M');
  ok('a saved price survives a second save unchanged', cleanUnits(u, 'rent').map((r) => r.price).join() === u.map((r) => r.price).join());
  // bedrooms, bathrooms, size and road on the edit page (the user's yes, 2027-01-02)
  const home = () => buildListing({ name: 'Palm Court', priceNum: '27.5', location: 'ruiru', beds: '5', baths: '4', area: '280', address: 'Mugutha road' }, []);
  const set = (patch, h = home()) => saveEdit({ added: [h], listings: {} }, { slug: h.slug, ...patch });
  const said = (patch, h) => { try { set(patch, h); return ''; } catch (e) { return e.message; } };
  const got = set({ beds: '4', baths: '5`', area: '208', address: '  Crawford  Road ' });
  ok('the four boxes save, with the figures strip under them', [got.beds, got.baths, got.area, got.address].join('|') === '4|5|208|Crawford Road' && JSON.stringify(got.facts) === JSON.stringify([['4', 'BR', 'bedrooms'], ['5', '', 'bathrooms'], ['208', '', 'm²']]), JSON.stringify(got.facts));
  const was = home(); const same = set({ status: 'Ready' }, home());
  ok('saving something else leaves them alone', ['beds', 'baths', 'area', 'address'].every((k) => same[k] === was[k]) && JSON.stringify(same.facts) === JSON.stringify(was.facts));
  ok('a count is read as he types it', ['2-3', '2 to 3', '2 & 3 bedrooms', '2–3', '3 beds', '0', '', '—', 'studio'].map((beds) => set({ beds }).beds).join('|') === '2–3|2–3|2–3|2–3|3||||', ['2-3', '2 to 3', '2 & 3 bedrooms', '2–3', '3 beds', '0', '', '—', 'studio'].map((beds) => set({ beds }).beds).join('|'));
  ok('a blank says "on request", never nought', JSON.stringify(set({ beds: '', baths: '0', area: '' }).facts) === JSON.stringify([['—', '', 'bedrooms on request'], ['—', '', 'bathrooms on request'], ['—', '', 'area on request']]));
  ok('what is not a count or a size is refused, and nothing is saved', /^Give the bedrooms as a number/.test(said({ beds: 'many' })) && /^Give the bathrooms/.test(said({ baths: '45' })) && /^Give the bedrooms/.test(said({ beds: '3-2' })) && /^Give the size/.test(said({ area: 'big' })) && (() => { const h = home(); said({ beds: '4', area: 'big' }, h); return h.beds === '5' && h.facts[0][0] === '5'; })(), said({ baths: '45' }));
  const yard = set({ area: '4,000 sqft' }); const { bareSize: bare } = await import('../scripts/site-data.mjs');
  ok('square feet typed as such print as square feet', bare(yard).area === '4,000' && bare(yard).areaUnit === 'sqft' && bare(yard).facts[2].join() === '4,000,,sqft', JSON.stringify(bare(yard).facts));
  const feet = { ...home(), area: '1,335–1,940', areaUnit: 'sqft' };
  ok('the form shows the unit, and a bare figure after it means m²', editorFields(feet).home.area === '1,335–1,940 sqft' && set({ area: '130' }, feet).areaUnit === 'm²' && editorFields(home()).home.area === '280');
  const plot = buildListing({ name: 'Plot', priceNum: '35', type: 'land', location: 'karen' }, []);
  ok('land and offices have a size but no rooms', editorFields(plot).home.rooms === false && set({ area: '1 acre', beds: '3' }, plot).facts.map((x) => x[0]).join('|') === '1 acre||35' && plot.beds === '', JSON.stringify(plot.facts));
  ok('the boxes are only on listings he made', editorFields({ kind: 'property', beds: 3 }).home === null && (() => { const c = { added: [], listings: {} }; saveEdit(c, { slug: 'x', beds: '9', address: 'No' }, { slug: 'x', kind: 'property', beds: 3, location: 'karen' }); return !('beds' in c.listings.x) && !('address' in c.listings.x); })());
  ok('a cleared road goes back to the area, also when both change', set({ address: '' }).address === 'Ruiru, Nairobi' && set({ address: '', location: 'karen' }).address === 'Karen, Nairobi' && set({ address: 'Ndege Road', location: 'karen' }).address === 'Ndege Road');
  ok('creating one follows the same rules', buildListing({ name: 'A', priceNum: '9', baths: '5`', beds: '3 beds' }, []).baths === '5' && (() => { try { buildListing({ name: 'A', priceNum: '9', beds: 'many' }, []); } catch { return true; } })());
  // moving a listing takes its written-for-him address along; one he typed stays (2027-01-02)
  const moved = (address) => applyEdit({ ...buildListing({ name: 'Move', priceNum: '9', location: 'westlands' }, []), address }, { location: 'upper-hill' });
  ok('an address we wrote follows the area, in capitals', buildListing({ name: 'Move', priceNum: '9', location: 'upper-hill' }, []).address === 'Upper Hill, Nairobi' && moved('westlands, Nairobi').address === 'Upper Hill, Nairobi' && moved('Westlands, Nairobi').address === 'Upper Hill, Nairobi', moved('westlands, Nairobi').address);
  ok('an address he typed is left alone', moved('Othaya Road').address === 'Othaya Road');
  // a range, and a decimal comma (2027-01-02): "12M – 12.9M" went live as KES 1.213K
  const one = (price, purpose = 'sale') => { try { return cleanUnits([{ name: 'x', price }], purpose)[0].price; } catch (e) { return `refused: ${e.message}`; } };
  const typed = { '8.8M – 9.7M': 'KES 8.8M – 9.7M', '12M – 12.9M': 'KES 12M – 12.9M', '12 - 12.9M': 'KES 12M – 12.9M', 'KSh 5.17M–5.5M': 'KES 5.17M – 5.5M', 'From 8.8M to 9.7M': 'KES 8.8M – 9.7M',
    '19.7M KSH - 28M KSH': 'KES 19.7M – 28M', '8,800,000 - 9,700,000': 'KES 8.8M – 9.7M', '800K - 1.2M': 'KES 800K – 1.2M', '12,13M': 'KES 12.13M', '12,5M': 'KES 12.5M', '9,666,294': 'KES 9.666M', '18 500 000': 'KES 18.5M',
    '8.6M': 'KES 8.6M', '8,600,000ksh': 'KES 8.6M', '8.6M (50% deposit)': 'KES 8.6M', '8.6 - 8.6M': 'KES 8.6M', 'KES 8.8M – 9.7M': 'KES 8.8M – 9.7M' };
  const wrong = Object.entries(typed).filter(([a, b]) => one(a) !== b).map(([a]) => `${a} -> ${one(a)}`);
  ok(`a price is read as it was typed, ranges included (${Object.keys(typed).length})`, !wrong.length, wrong.join('; '));
  ok('a rent range too, and it survives a second save', one('45,000 - 60,000', 'rent') === 'KES 45K – 60K a month' && one('KES 45K – 60K a month', 'rent') === 'KES 45K – 60K a month' && one('120,000ksh', 'rent') === 'KES 120K a month', one('45,000 - 60,000', 'rent'));
  ok('a sale price under KES 50,000 is refused, in plain words', /^refused: The price for "x" comes out as KES 1,213\. Check it/.test(one('1.213K')) && /^refused/.test(one('39K')) && one('1.5K', 'rent') === 'KES 1.5K a month', one('1.213K'));
  ok('the main price box reads the same way', P('12,5', 'M').num === '12.5' && P('8.8 - 28.6', 'M').num === '8.8' && P('18 500 000', 'M').num === '18.5' && P('1,335', 'K').num === '1.335');
  const { priceRange: span } = await import('../scripts/build-pages.mjs');
  const spanOf = (units, purpose = 'sale') => span({ purpose, units: units.map((price) => ({ price })), price: { num: '9', unit: 'M', label: 'KES 9M' } }).join();
  ok('the website reads both ends of a range and ignores a slip', spanOf(['KES 8.8M – 9.7M', 'KES 12M – 12.9M']) === '8.8,12.9' && spanOf(['KES 1.213K', 'KES 12M']) === '9,12' && spanOf(['KES 45K – 60K a month'], 'rent') === '0.045,9', spanOf(['KES 1.213K', 'KES 12M']));
  let threw = false; try { cleanUnits([{ name: 'x', price: 'call us' }], 'rent'); } catch { threw = true; }
  ok('a price that is not a number is refused, not guessed', threw);
  // the generator's budget filter must read these as thousands, not millions
  const bp = readFileSync(new URL('../scripts/build-pages.mjs', import.meta.url), 'utf8');
  const unitOf = new Function(`return ${bp.match(/const unitOf = (\(s\) => [^;]+);/)[1]}`)();
  ok('the generator reads a cleaned rent as K', unitOf(u[0].price) === 'K');

  const a = cleanAmenities('✅ Gym\n- Pool\n\n• gym\n***\n▪ Borehole');
  ok('amenities lose bullets, blanks and repeats', JSON.stringify(a) === '["Gym","Pool","Borehole"]', JSON.stringify(a));

  const prop = { kind: 'property', purpose: 'rent', intro: 'Lead', about: ['Body one', 'Body two'], features: [] };
  applyEdit(prop, { status: 'to let', images: {} });
  ok('a save without the description keeps every paragraph', prop.about.length === 2);
  applyEdit(prop, { intro: 'New lead\n\nPara A\nPara B', amenities: 'Lift', units: [{ name: '2 bed', price: '90,000' }] });
  ok('the description splits into lead and paragraphs', prop.intro === 'New lead' && prop.about.join('|') === 'Para A|Para B');
  ok('a property keeps amenities in features', prop.features.join() === 'Lift' && !prop.amenities);
  ok('a property takes unit types', prop.units.length === 1);

  const dev = { kind: 'development', purpose: 'sale', intro: 'x', about: [], amenities: ['Pool'], units: [{ name: 'Hand-authored', plan: '2br' }] };
  const o = overrideFields(dev, { amenities: 'Gym', units: [{ name: 'Overwrite', price: '1' }] });
  ok('a development keeps amenities in amenities', o.amenities && o.amenities[0] === 'Gym' && !o.features);
  ok('a development\'s unit table is never written by the dashboard', o.units === undefined);
  ok('the editor gets no unit rows for a development', editorFields(dev).units === null);

  for (const f of ['server.mjs', 'worker.mjs']) {
    const src = readFileSync(new URL(`./${f}`, import.meta.url), 'utf8');
    ok(`${f} sends the editor fields`, /\.\.\.editorFields\(/.test(src));
    ok(`${f} saves through the shared rules`, /saveEdit\(/.test(src));
  }
}

/* ---------- the client's own headline (2026-12-22) ---------- */
{
  console.log('\nheadline');
  const his = 'Syokimau studio, 1beds, 2beds, 3 beds and 4 beds for sale';
  ok('his headline is kept exactly as typed', cleanTitle(his) === his);
  ok('spaces tidied, full stop dropped', cleanTitle('  New  homes in\nSyokimau.  ') === 'New homes in Syokimau');
  ok('blank or punctuation reads as no headline', cleanTitle('') === '' && cleanTitle(' — ') === '' && cleanTitle(undefined) === '');
  await throws('an over-long headline is refused, not cut', () => cleanTitle('x'.repeat(111)), /under 110/);
  ok('title is an editable field the cleaning owns', EDITABLE.includes('title') && OWNED_BY_APPLY.includes('title'));
  const made = buildListing({ name: 'Syokimau homes', location: 'syokimau', priceNum: '4', priceUnit: 'M', title: his + '.' }, []);
  ok('create stores the headline', made.title === his);
  ok('create without one stores none (the generator writes it)', !('title' in buildListing({ name: 'X homes', priceNum: '4', priceUnit: 'M' }, [])));
  ok('the old two-part section heading is untouched', Array.isArray(made.headline));
  const edited = applyEdit({ ...made }, { title: '  Studio to 4 bedroom apartments in Syokimau ' });
  ok('edit cleans it', edited.title === 'Studio to 4 bedroom apartments in Syokimau');
  ok('clearing the box clears it', applyEdit({ ...made }, { title: '' }).title === '');
  ok('an edit that leaves the box alone keeps it', applyEdit({ ...made }, { status: 'x' }).title === his);
  ok('overrides layer cleans it too', overrideFields({ kind: 'development' }, { title: 'A b.' }).title === 'A b');
  ok('the edit form is sent it', editorFields(made).title === his && editorFields({ kind: 'property' }).title === '');
}

/* ---------- newest first (2026-12-23) ---------- */
{
  console.log('\nnewest first');
  const base = [{ slug: 'b1' }, { slug: 'b2' }];
  const added = [{ slug: 'a1' }, { slug: 'a2' }, { slug: 'a3' }];
  const order = (xs) => xs.map((l) => l.slug).join(',');
  ok('latest created first, then the hand-authored in their order', order(newestFirst([...base, ...added], added)) === 'a3,a2,a1,b1,b2');
  ok('works whatever order it is handed', order(newestFirst([added[1], base[1], added[0], base[0], added[2]], added)) === 'a3,a2,a1,b2,b1');
  ok('nothing created: unchanged', order(newestFirst(base, [])) === 'b1,b2');
  const site = readFileSync(new URL('../scripts/site-data.mjs', import.meta.url), 'utf8');
  ok('the site orders the same way', /LISTINGS = \[\.\.\.\[\.\.\.\(EDITS\.added \|\| \[\]\)\]\.reverse\(\), \.\.\.BASE_LISTINGS\]/.test(site));
}

/* ---------- the Worker can commit a big file (2026-12-23) ---------- */
{
  console.log('\nlarge commits');
  const w = readFileSync(new URL('./worker.mjs', import.meta.url), 'utf8');
  const src = (w.match(/const toB64 = [\s\S]*?\n};/) || [''])[0];
  ok('toB64 does not spread a whole file into one call', src && !/fromCharCode\(\.\.\.new TextEncoder/.test(src));
  const toB64 = new Function(`${src.replace('const toB64 =', 'return')}`)();
  const man = readFileSync(new URL('../brand_assets/uploads/manifest.json', import.meta.url), 'utf8');
  const big = man.repeat(4) + '📍 – é ² —';
  ok(`encodes ${Math.round(big.length / 1000)}KB exactly`, toB64(big) === Buffer.from(big).toString('base64'));
}

/* ---------- position numbers (2026-12-23) ---------- */
{
  console.log('\nposition');
  ok('blank is no position', cleanPosition('') === null && cleanPosition(undefined) === null && cleanPosition(' ') === null);
  ok('a whole number is kept', cleanPosition(' 3 ') === 3);
  for (const bad of ['0', '-1', '1.5', 'first', '1000']) await throws(`"${bad}" is refused`, () => cleanPosition(bad), /whole number/);
  const order = (xs) => xs.map((l) => l.slug).join(',');
  const list = [{ slug: 'new' }, { slug: 'p2', position: 2 }, { slug: 'mid' }, { slug: 'p1', position: 1 }, { slug: 'old' }, { slug: 'p2b', position: 2 }];
  ok('numbered first, lowest first; the rest keep newest-first', order(byPosition(list)) === 'p1,p2,p2b,new,mid,old');
  ok('a cleared position (null) ranks with the unnumbered', rankOf({ position: null }) === Infinity);
  ok('editing sets and clears it', applyEdit({ slug: 'x', kind: 'property' }, { position: '4' }).position === 4
    && applyEdit({ slug: 'x', kind: 'property', position: 4 }, { position: '' }).position === null);
  ok('an edit that leaves it alone keeps it', applyEdit({ slug: 'x', kind: 'property', position: 4 }, { status: 'y' }).position === 4);
  ok('a hand-authored listing takes it through the overrides', overrideFields({ kind: 'development' }, { position: '1' }).position === 1);
  ok('the edit form is sent it', editorFields({ kind: 'property', position: 2 }).position === 2 && editorFields({ kind: 'property' }).position === null);
  ok('position is editable and cleaned', EDITABLE.includes('position') && OWNED_BY_APPLY.includes('position'));
  const site = readFileSync(new URL('../scripts/site-data.mjs', import.meta.url), 'utf8');
  ok('the site ranks by position after the overrides merge', /\.map\(\(l\) => \{[\s\S]*?\}\)\s*\/\*[\s\S]*?\*\/\s*\.sort\(/.test(site)
    && /Number\.isInteger\(l\.position\) && l\.position > 0 \? l\.position : Infinity/.test(site));
}

/* ---------- area and the Developments page (2026-12-24) ---------- */
{
  console.log('\narea and developments');
  ok('Ruaka and Thigiri are on the menu', LOCATION_KEYS.includes('ruaka') && LOCATION_KEYS.includes('thigiri'));
  await throws('an area off the menu is refused', () => cleanLocation('mars'), /from the list/);
  const made = buildListing({ name: 'Loftel', location: 'westlands', purpose: 'rent', priceNum: '60', priceUnit: 'K' }, []);
  applyEdit(made, { location: 'ruaka' });
  ok('changing the area moves it, and the heading it wrote follows', made.location === 'ruaka' && made.headline[1] === 'in Ruaka.');
  const hand = { kind: 'property', location: 'westlands', headline: ['Ivy', 'on Mogotio Road.'] };
  ok('a heading written by hand is left alone', !('headline' in overrideFields(hand, { location: 'kilimani' })));
  ok('a property can be ticked onto Developments', applyEdit({ kind: 'property' }, { inDevelopments: true }).inDevelopments === true
    && applyEdit({ kind: 'property', inDevelopments: true }, { inDevelopments: false }).inDevelopments === false);
  ok('only a real true ticks it', applyEdit({ kind: 'property' }, { inDevelopments: 'yes' }).inDevelopments === false);
  ok('a development has no box (it is always there)', editorFields({ kind: 'development' }).inDevelopments === null
    && !('inDevelopments' in overrideFields({ kind: 'development' }, { inDevelopments: true })));
  ok('both are editable and cleaned', ['location', 'inDevelopments'].every((f) => EDITABLE.includes(f) && OWNED_BY_APPLY.includes(f)));
  const site = readFileSync(new URL('../scripts/site-data.mjs', import.meta.url), 'utf8');
  ok('the site carries them', /ruaka: \{/.test(site) && /thigiri: \{/.test(site) && /SHOWCASE = LISTINGS\.filter\(\(l\) => l\.kind === 'development' \|\| l\.inDevelopments\)/.test(site));
}

/* ---------- ready / off plan, furnished / unfurnished (2026-12-24) ---------- */
{
  console.log('\nstage and furnishing');
  ok('stage: blank is not set; the two choices are kept', cleanStage('') === null && cleanStage('Off-plan') === 'offplan' && cleanStage('ready') === 'ready');
  await throws('stage: anything else is refused', () => cleanStage('soon'), /Ready or Off plan/);
  ok('furnishing: blank, or one of the two', cleanFurnished('') === '' && cleanFurnished('furnished') === 'Furnished' && cleanFurnished('Unfurnished') === 'Unfurnished');
  await throws('furnishing: anything else is refused', () => cleanFurnished('semi'), /Furnished or Unfurnished/);
  ok('an edit sets and clears them', applyEdit({ kind: 'property' }, { stage: 'offplan' }).stage === 'offplan'
    && applyEdit({ kind: 'property', stage: 'ready' }, { stage: '' }).stage === null
    && applyEdit({ kind: 'property' }, { furnished: 'furnished' }).furnished === 'Furnished');
  ok('both are editable and cleaned', ['stage', 'furnished'].every((f) => EDITABLE.includes(f) && OWNED_BY_APPLY.includes(f)));
  ok('the form is sent them', editorFields({ kind: 'property', stage: 'ready', furnished: 'Unfurnished' }).stage === 'ready'
    && editorFields({ kind: 'property', furnished: 'Unfurnished' }).furnished === 'Unfurnished' && editorFields({ kind: 'property' }).furnished === '');
  const sale = buildListing({ ...base, stage: 'offplan', furnished: 'furnished' }, []);
  const let_ = buildListing({ ...base, purpose: 'rent', priceNum: '90', priceUnit: 'K', stage: 'ready', furnished: 'furnished' }, []);
  ok('a new sale takes a stage and no furnishing; a new let the reverse', sale.stage === 'offplan' && !sale.furnished && let_.furnished === 'Furnished' && !let_.stage);
  // read out of build-pages.mjs as text: importing it would run the whole build
  const gen = readFileSync(new URL('../scripts/build-pages.mjs', import.meta.url), 'utf8');
  const src = ['const STAGE_RE = ', 'export function stageOf(', 'export function furnishOf(']
    .map((head) => { const i = gen.indexOf(head); return i < 0 ? '' : gen.slice(i, gen.indexOf('\n}', i) + 2 || undefined).replace(/^export /, ''); });
  const STAGE_LINE = gen.slice(gen.indexOf('const STAGE_RE = '), gen.indexOf('\n', gen.indexOf('const STAGE_RE = ')));
  const { stageOf, furnishOf } = new Function(`${STAGE_LINE}\n${src[1]}\n${src[2]}\nreturn { stageOf, furnishOf };`)();
  ok('the generator still has both', !!src[1] && !!src[2]);
  {
    ok('the site reads his status when the box is not set', stageOf({ purpose: 'sale', status: '0ff-plan' }) === 'offplan'
      && stageOf({ purpose: 'sale', status: 'New & ready' }) === 'ready' && stageOf({ purpose: 'sale', status: 'For sale' }) === null
      && stageOf({ purpose: 'sale', status: 'For sale', year: 'Completing December 2026' }) === 'offplan');
    ok('the box wins over the status', stageOf({ purpose: 'sale', status: 'Ready', stage: 'offplan' }) === 'offplan');
    ok('furnishing from the write-up only when it names one', furnishOf({ purpose: 'rent', intro: 'Fully Furnished 2 beds' }) === 'furnished'
      && furnishOf({ purpose: 'rent', intro: 'furnished or unfurnished' }) === null && furnishOf({ purpose: 'rent', intro: 'semi-furnished' }) === null
      && furnishOf({ purpose: 'rent', intro: 'x', furnished: 'Unfurnished' }) === 'unfurnished');
  }
}

/* ---------- one listing's edits must never reach another (2026-12-27) ---------- */
{
  console.log('\nedit form isolation');
  const a = readFileSync(new URL('./public/app.js', import.meta.url), 'utf8');
  const w = a.slice(a.indexOf('  function wire(l) {'), a.indexOf('/* ---------- add a property'));
  const on = [...w.matchAll(/\n    pane\.addEventListener\([\s\S]*?\n    \}(.*)\);\n/g)];
  ok('every handler wire() puts on the pane is removed when another listing opens', on.length === 2 && on.every((m) => m[1] === ', { signal }'), String(on.map((m) => m[1])));
  ok('the page and the server agree on the form version', new RegExp(`FORM_VERSION = '${FORM_VERSION}'`).test(a));

  /* 2026-12-28: photographs finishing used to redraw whatever was open. These hold the shape of the
     fix; the behaviour is tested in a browser, which this file cannot do. */
  const body = (head) => { const i = a.indexOf(head); return a.slice(i, a.indexOf('\n  }\n', i)); };
  ok('refreshing the list never touches the pane', body('async function refresh()').length > 100 && !/renderOne|data-pane|clearPane/.test(body('async function refresh()')));
  ok('nor does a photograph landing, or a batch finishing', ['function photoLanded(', 'async function batchDone(', 'async function sendPhotos('].every((h) => a.includes(h) && !/renderOne|renderNew|innerHTML|clearPane/.test(body(h))));
  ok('uploads live outside the form', !/uploadOne|let busy/.test(w.slice(0, w.indexOf('/* ---------- photographs going up'))));
  ok('a photograph names its listing and the form version', /\/photo\?listing=\$\{encodeURIComponent\(slug\)\}/.test(a) && /'x-dash-form': FORM_VERSION \}, body: fd/.test(a));
}

/* ---------- one save, one photograph, both runtimes (2026-12-28) ---------- */
{
  console.log('\nsaves and photographs');
  const c = { added: [{ slug: 'a', kind: 'property', status: 'x', images: { cover: 'k1', gallery: ['k2-g'] }, alt: { k1: 'one' }, price: {} }], listings: {}, removed: [] };
  const base = { slug: 'b', kind: 'property', images: { cover: 'h1', gallery: ['h2-g'], hero: 'h1' }, alt: { h1: 'hand' } };
  ok('no such listing is null, not a crash', saveEdit(c, { slug: 'zz' }) === null && attachPhoto(c, 'zz', 'k') === null);
  saveEdit(c, { slug: 'a', status: 'y', nefarious: 1 });
  ok('only what is sent changes, and only fields the form owns', c.added[0].status === 'y' && c.added[0].images.gallery.length === 1 && !('nefarious' in c.added[0]));
  attachPhoto(c, 'b', 'n1', base);
  ok('a hand-authored listing keeps its own photographs, and base is not altered', JSON.stringify(c.listings.b.images) === JSON.stringify({ cover: 'h1', gallery: ['h2-g', 'n1-g'], hero: 'h1' }) && base.images.gallery.length === 1);
  attachPhoto(c, 'b', 'n1', base); attachPhoto(c, 'a', 'k1');
  ok('a photograph already on a listing is not put on it twice', c.listings.b.images.gallery.join() === 'h2-g,n1-g' && c.added[0].images.gallery.join() === 'k2-g');
  saveEdit(c, { slug: 'b', alt: { 'n1-g': 'new' } }, base); saveEdit(c, { slug: 'b', alt: { 'h2-g': 'two' } }, base);
  const tidy = (slug, b) => { const t = { added: [{ slug: 'a', kind: 'property', images: {}, price: {} }], listings: {}, removed: [] }; return saveEdit(t, { slug, title: '  A  headline. ', intro: 'One\n\nTwo', amenities: '- Gym' }, b); };
  ok('an edit is cleaned the same way on both kinds of listing', [tidy('a'), tidy('b', base)].every((l) => l.title === 'A headline' && l.intro === 'One' && l.about.join() === 'Two' && l.features.join() === 'Gym'));
  ok('descriptions add up', JSON.stringify(c.listings.b.alt) === JSON.stringify({ 'n1-g': 'new', 'h2-g': 'two' }));
  ok('a set the page has seen whole is taken as sent', keepUnseen({ cover: 'k1', gallery: ['k2-g'] }, { cover: 'k2-g', gallery: [] }, ['k1', 'k2-g']).gallery.length === 0);
  ok('an older page, which sends no list, is taken at its word', keepUnseen({ cover: 'k1', gallery: ['k9-g'] }, { cover: 'k1', gallery: [] }, undefined).gallery.length === 0);
  ok('a main photograph it never showed is kept', JSON.stringify(keepUnseen({ cover: 'k1', gallery: [] }, { cover: null, gallery: [] }, [])) === JSON.stringify({ cover: 'k1', gallery: [] }));
  const both = ['./worker.mjs', './server.mjs'].map((x) => readFileSync(new URL(x, import.meta.url), 'utf8'));
  ok('both runtimes go through the same two functions', both.every((t) => /saveEdit\(c, patch, /.test(t) && /attachPhoto\(c, slug, key, /.test(t) && !/OWNED_BY_APPLY/.test(t)));
}

/* ---------- renaming a listing (2026-12-27) ---------- */
{
  console.log('\nrenaming');
  const l = buildListing({ name: '254 Peponi ASpartments', priceNum: '45', location: 'westlands' }, []);
  applyEdit(l, { name: '  254 Peponi  Apartments ' });
  ok('the name changes and the web address does not', l.name === '254 Peponi Apartments' && l.slug === '254-peponi-aspartments');
  ok('the heading that carried the name follows', l.headline[0] === '254 Peponi Apartments');
  applyEdit(l, { status: 'Ready' });
  ok('a save without a name leaves it alone', l.name === '254 Peponi Apartments');
  await throws('a blank name is refused', () => applyEdit(l, { name: ' ' }), /name/);
  await throws('so is a very long one', () => applyEdit(l, { name: 'x'.repeat(91) }), /under 90/);
  ok('a hand-authored listing is not renamed', !('name' in overrideFields({ name: 'A' }, { name: 'B' })) && OWNED_BY_APPLY.includes('name'));
}

/* ---------- the dashboard's state is in D1, not KV (2026-12-27); behaviour is in worker.test.mjs ---------- */
{
  console.log('\nstorage');
  const w = readFileSync(new URL('./worker.mjs', import.meta.url), 'utf8');
  const toml = readFileSync(new URL('./wrangler.toml', import.meta.url), 'utf8');
  ok('nothing uses KV (1,000 writes a day on the free plan)', !/env\.STATE/.test(w) && !/^\[\[kv_namespaces/m.test(toml));
  ok('storage errors are rewritten before they reach the agency', /D1_\|SQLITE_\|limit exceeded/.test(w));
}

/* ---------- the search-page clean-up must never delete a listing page (2026-12-26) ---------- */
{
  console.log('\nsearch-page clean-up');
  const gen = readFileSync(new URL('../scripts/build-pages.mjs', import.meta.url), 'utf8');
  const re = new Function(`return ${gen.match(/const SEARCH_FILE_RE = (\/.+\/);/)[1]}`)();
  ok('a listing named "… for sale in Lavington" is not a search page', !re.test('listing-5-bedrooms-plus-2-dsqs-for-sale-in-lavington.html') && !re.test('listing-5-bedroom-mansion-for-sale-in-runda-paradise.html'));
  ok('a search page still is', re.test('apartments-for-sale-in-lavington.html') && re.test('houses-for-rent-in-nairobi.html'));
  ok('and the clean-up also skips anything the listings want', /SEARCH_FILE_RE\.test\(f\) && !wantSearch\.has\(f\) && !want\.has\(f\)/.test(gen));
}

/* ---------- photo keys: a laptop batch must not collapse to one name (2026-12-25) ---------- */
{
  console.log('\nphoto keys');
  const slug = '5-bedrooms-with-dsq-in-peponi-road-thigiri';
  const names = ['WhatsApp Image 2026-12-24 at 12.20.15', 'WhatsApp Image 2026-12-24 at 12.20.16', 'WhatsApp Image 2026-12-24 at 12.20.15 (1)'];
  const keys = names.map((n) => photoKey(`${slug}-${n}`));
  ok('a long slug and WhatsApp file names give three different keys', new Set(keys).size === 3 && keys.every((k) => k.length <= 60 && k.startsWith('5-bedrooms-with-dsq')));
  ok('a short key is unchanged', photoKey('golden-apple-IMG_2034') === 'golden-apple-img-2034');
  const taken = new Set(['golden-apple-image', 'golden-apple-image-2']);
  ok('a taken key gets the next number, never a refusal', (await freeKey('golden-apple-image', (k) => taken.has(k))) === 'golden-apple-image-3'
    && (await freeKey('golden-apple-new', (k) => taken.has(k))) === 'golden-apple-new');
  const both = [readFileSync(new URL('./worker.mjs', import.meta.url), 'utf8'), readFileSync(new URL('./server.mjs', import.meta.url), 'utf8')];
  ok('neither runtime refuses an upload for its name any more', both.every((t) => !/already a photo called/.test(t) && /freeKey\(/.test(t)));
}

/* ---------- "Also available" on the card (2026-12-24) ---------- */
{
  console.log('\nalso available');
  ok('kept in his words, label taken off', cleanAlso('Also available: 1, 2, 3 & 4 bedrooms.') === '1, 2, 3 & 4 bedrooms' && cleanAlso('  ') === '');
  await throws('too long is refused, not cut', () => cleanAlso('x'.repeat(61)), /under 60/);
  ok('editable, cleaned, sent to the form, taken on create', EDITABLE.includes('alsoAvailable') && OWNED_BY_APPLY.includes('alsoAvailable')
    && applyEdit({ kind: 'property' }, { alsoAvailable: 'Studio & 1 bedroom' }).alsoAvailable === 'Studio & 1 bedroom'
    && editorFields({ kind: 'property' }).alsoAvailable === ''
    && buildListing({ ...base, alsoAvailable: '3 & 4 bedrooms' }, []).alsoAvailable === '3 & 4 bedrooms');
  const gen = readFileSync(new URL('../scripts/build-pages.mjs', import.meta.url), 'utf8');
  const fn = (h) => { const i = gen.indexOf(h); return gen.slice(i, gen.indexOf('\n}', i) + 2).replace(/^export /, ''); };
  const { alsoLine } = new Function(`${fn('export function bedSizesOf(')}\n${fn('export function alsoLine(')}\nreturn { alsoLine };`)();
  ok('his words win', alsoLine({ alsoAvailable: '1, 2, 3 & 4 bedrooms', units: [{ name: '1 bed' }, { name: '2 bed' }] }) === '1, 2, 3 & 4 bedrooms');
  ok('otherwise from the unit table, in his spellings', alsoLine({ units: [{ name: '1bedoom' }, { name: '2 Bedroom (Master Ensuite)' }, { name: '2 bedroom + DSQ' }] }) === '1 & 2 bedrooms'
    && alsoLine({ units: [{ name: 'Studio' }, { name: '1 bedroom' }, { name: '4beds plus dsq' }] }) === 'Studio, 1 & 4 bedrooms');
  ok('position can be set when the listing is created', buildListing({ ...base, position: '2' }, []).position === 2 && buildListing({ ...base, position: '' }, []).position === undefined);
  await throws('a position that is not a whole number is refused on create too', () => buildListing({ ...base, position: 'first' }, []), /whole number/);
  ok('one size, or none, writes nothing', alsoLine({ units: [{ name: '4 bedrooms villas' }] }) === '' && alsoLine({}) === '');
}

/* ---------- visitor counts (2026-12-24) ---------- */
{
  console.log('\nvisitors');
  const { pageOf, isBot, dayOf, series } = await import('./stats.mjs');
  ok('a page is stored as its path, without .html or the query', pageOf('https://evolvepearlestates.co.ke/listing-loftel-ruaka.html?x=1') === '/listing-loftel-ruaka'
    && pageOf('https://evolvepearlestates.co.ke/index.html') === '/');
  ok('only the live domain counts', pageOf('https://evolve-pearl-estates-demo.vercel.app/') === null && pageOf('http://localhost:3002/') === null && pageOf('junk') === null);
  ok('crawlers and link previews are not visitors', isBot('Googlebot/2.1') && isBot('WhatsApp/2.23') && isBot('') && !isBot('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0) Safari/604.1'));
  ok('a day is a Nairobi day', dayOf(Date.parse('2026-12-24T21:30:00Z')) === '2026-12-25' && dayOf(Date.parse('2026-12-24T20:59:00Z')) === '2026-12-24');
  const s3 = series([{ day: '2026-12-23', visitors: 4, views: 9 }], 3, '2026-12-24');
  ok('quiet days show as nought, oldest first', s3.map((d) => d.visitors).join() === '0,4,0' && s3[2].day === '2026-12-24');
  const w = readFileSync(new URL('./worker.mjs', import.meta.url), 'utf8');
  ok('the beacon is answered before the sign-in check', w.indexOf("path === '/hit'") > 0 && w.indexOf("path === '/hit'") < w.indexOf('verifySession(secret, cookieOf(req))'));
  ok('the numbers themselves need a sign-in', w.indexOf("'/api/stats'") > w.indexOf('verifySession(secret, cookieOf(req))'));
  const st = readFileSync(new URL('./stats.mjs', import.meta.url), 'utf8');
  ok('no IP address is written', !/bind\([^)]*\bip\b/.test(st));
}

/* ---------- what the website reads off a listing (2026-12-28) ---------- */
{
  console.log('\nthe website: filters, main photograph, summary');
  // importing the generator does not run the build: that part only runs when it is the script itself
  const { maxBeds, priceRange, coverOf, altOf, linesOf, summaryOf, overviewHeading, bandCells, listingPage } = await import('../scripts/build-pages.mjs');
  const { LISTINGS } = await import('../scripts/site-data.mjs');
  const beds = (o) => maxBeds({ beds: '', ...o });
  ok('bedrooms come from the unit table too', beds({ beds: '1', units: [{ name: 'Studio' }, { name: '2 Bedroom + DSQ' }, { name: '4beds plus dsq' }] }) === 4);
  ok('and from "Also available", however it is written', beds({ beds: '3', alsoAvailable: '4 & 5 beds' }) === 5 && beds({ alsoAvailable: 'studio, 1beds and 2 beds' }) === 2
    && beds({ alsoAvailable: '1, 2, 3, and 4 beds' }) === 4 && beds({ alsoAvailable: '1,2 & 3br' }) === 3 && beds({ alsoAvailable: '2 to 5 bedrooms' }) === 5);
  ok('a price or a floor is not a bedroom', beds({ alsoAvailable: 'Luxury 5-Bedroom Villa for Sale in Lavington – KSh 115M' }) === 5 && beds({ alsoAvailable: '40 units on 12 floors' }) === 0);
  const start = Date.now(); beds({ alsoAvailable: '1'.repeat(60) + '!' }); ok('a long row of digits does not hang the build', Date.now() - start < 100);
  const span = (label, num, unit = 'M', units) => priceRange({ price: { label, num, unit }, units }).join('-');
  ok('both ends of a price range count', span('19.7M KSH - 28M KSH', '19.7') === '19.7-28' && span('75M Ksh - 80M Kes', '80') === '75-80');
  ok('a comma can be the decimal point, or not', span('7.5M Ksh - 16,7M Ksh', '7.5') === '7.5-16.7' && span('KES 1,500K', '1500', 'K') === '1.5-1.5');
  ok('one price stays one price', span('KES 20.805M', '20.805') === '20.805-20.805' && span('From KES 120K a month', '120', 'K') === '0.12-0.12' && span('KES 18.2M (170 m²)', '18.2') === '18.2-18.2');
  ok('the unit table still counts', span('From KES 7M', '7', 'M', [{ price: 'KES 40M' }]) === '7-40');

  const has = Object.keys(JSON.parse(readFileSync(new URL('../brand_assets/uploads/manifest.json', import.meta.url), 'utf8')));
  const crop = has.find((k) => k.endsWith('-g') && has.includes(k.slice(0, -2)));
  ok('a main photograph kept as its gallery crop is shown in full', coverOf({ images: { cover: crop } }) === crop.slice(0, -2) && coverOf({ images: { cover: 'not-there-g' } }) === 'not-there-g');
  ok('every live listing has a share card', LISTINGS.every((l) => existsSync(new URL(`../brand_assets/optimized/${coverOf(l)}-og.jpg`, import.meta.url)) || has.includes(`${coverOf(l)}-og`)),
    LISTINGS.filter((l) => !has.includes(`${coverOf(l)}-og`)).map((l) => l.slug).join());
  ok('a description follows the photograph, not the crop', altOf({ name: 'N', alt: { 'x-g': 'The pool' } }, 'x') === 'The pool' && altOf({ name: 'N', alt: { x: 'The pool' } }, 'x-g') === 'The pool' && altOf({ name: 'N', alt: {} }, 'x') === 'N');

  const ad = { intro: 'www.evolvepearlestates.co.ke', about: ['📍Thigiri', 'Set within a leafy enclave along Peponi Road.', 'www.evolvepearlestates.co.ke'] };
  ok('an advert that opens with the web address starts at its first real line', linesOf(ad).join('|') === ad.about.join('|'));
  ok('and is summed up by the first line that says something', summaryOf(ad) === ad.about[1]);
  ok('a write-up of one short line is its own summary', summaryOf({ intro: 'Four bedrooms', about: [] }) === 'Four bedrooms' && summaryOf({ intro: 'https://x.co', about: [] }) === 'https://x.co');
  ok('a long first paragraph is stored whole and only shortened for the summary', describe('word '.repeat(120)).intro.length > 590 && summaryOf({ intro: 'word '.repeat(120) }).length <= 241);
  // the marks in what he pastes become the real thing, and his words are all still there (2027-01-02)
  const { writeUp } = await import('../scripts/build-pages.mjs');
  const wu = (...a) => writeUp(a).join('');
  ok('bold, and a mark left open, show no asterisks', wu('Opposite **The Junction Mall**, near town') === '<p class="wel-lead">Opposite <strong>The Junction Mall</strong>, near town</p>' && wu('Call: 0725 880133**') === '<p class="wel-lead">Call: 0725 880133</p>' && wu('*Prices vary. Ask us.*') === '<p class="wel-lead">Prices vary. Ask us.</p>', wu('*Prices vary. Ask us.*'));
  ok('a star that means something stays', wu('A 5* hotel nearby, 3 * 4 m') === '<p class="wel-lead">A 5* hotel nearby, 3 * 4 m</p>', wu('A 5* hotel nearby, 3 * 4 m'));
  ok('headings', wu('### Payment & terms') === '<h3 class="wu-head">Payment &amp; terms</h3>' && wu('**Amenities:**') === '<h3 class="wu-head">Amenities:</h3>');
  ok('lines with dashes become one list', wu('- Lift', '- **Gym**', 'Near town') === '<ul class="wu-list"><li>Lift</li><li><strong>Gym</strong></li></ul><p class="wel-lead">Near town</p>', wu('- Lift', '- **Gym**', 'Near town'));
  ok('lines with bars become a table', wu('| Size | Price |', '| --- | --- |', '| 64 sqm | KSh 8.8M |') === '<table class="wu-table"><thead><tr><th scope="col">Size</th><th scope="col">Price</th></tr></thead><tbody><tr><td>64 sqm</td><td>KSh 8.8M</td></tr></tbody></table>', wu('| Size | Price |', '| --- | --- |', '| 64 sqm | KSh 8.8M |'));
  ok('a bar inside a sentence is his and stays', wu('Studio | KSh 2.83M') === '<p class="wel-lead">Studio | KSh 2.83M</p>');
  ok('nothing he pastes can run as code', !/<script|<img/.test(wu('**<script>x</script>**', '- <img src=x>', '| <script> | a |', '# <img>')));
  const words = (s) => s.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").match(/[\p{L}\p{N}]+/gu) || [];
  const lost = LISTINGS.filter((l) => { const src = linesOf(l).filter((x) => !/^\s*\|[\s:|-]+$/.test(x)); return words(writeUp(linesOf(l)).join(' ')).join() !== words(src.join(' ')).join(); }).map((l) => l.slug);
  ok(`every word of every write-up is still on its page, in order (${LISTINGS.length})`, !lost.length, lost.join());
  const marked = LISTINGS.filter((l) => /\*\*|(^|>)\s*(\||#{1,6} |- )/.test(writeUp(linesOf(l)).join('\n')) || /\*\*|^\s*[|#]/.test(summaryOf(l))).map((l) => l.slug);
  ok('no stray marks on any live listing', !marked.length, marked.join());
  const plain = (html) => html.replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"');
  const head = (name, headline, more) => plain(overviewHeading({ name, headline, location: 'kilimani', category: 'residential', ...more }));
  ok('a name with commas is not cut down to its first number', head('3, 4 & 5 beds plus dsq', ['3', 'in Kilimani.']) === '3, 4 & 5 beds plus dsq in Kilimani.' && head('3', ['3', 'in Kilimani.']) === 'About this home in Kilimani.');
  ok('the heading names the area once', head('Loftel Kilimani', ['Loftel Kilimani', 'in Kilimani.']) === 'Loftel Kilimani' && head('3, 4 & 5 beds for sale in Kilimani', ['3', 'in Kilimani.']) === '3, 4 & 5 beds for sale in Kilimani');
  ok('and is otherwise left as it was', head('PineCrest', ['PineCrest', 'in Kilimani.']) === 'PineCrest in Kilimani.' && head('X', ['Three layouts,', 'one rooftop.']) === 'Three layouts, one rooftop.');
  // the enquiry card: one on every listing, and it asks about that listing and no other
  const cards = LISTINGS.map((l) => [l, [...listingPage(l).matchAll(/<form class="ask-form"[^>]*data-lead-opening="([^"]*)"/g)].map((m) => plain(m[1]))]);
  const wrong = cards.filter(([l, c]) => c.length !== 1 || !c[0].startsWith(`I'm interested in ${l.name} (`) || !c[0].endsWith(`, ref ${l.ref}).`)).map(([l]) => l.slug);
  ok(`every listing has one enquiry card, about itself (${cards.length})`, cards.length > 0 && !wrong.length, wrong.join());
  // every enquiry about a listing carries the link to its own page (client's ask, 2027-01-01)
  const site = (await import('../scripts/site-data.mjs')).BRAND.siteUrl;
  const unlinked = LISTINGS.filter((l) => {
    const url = `${site}/listing-${l.slug}.html`;
    const html = listingPage(l);
    const asks = [...html.matchAll(/https:\/\/wa\.me\/\d+\?text=([^"&]+)/g)].map((m) => decodeURIComponent(m[1])).filter((t) => t.includes(`ref ${l.ref})`));
    return !html.includes(`data-lead-link="${url}"`) || !asks.length || asks.some((t) => !t.includes(`\n${url}\n`));
  }).map((l) => l.slug);
  ok('every enquiry about a listing carries the link to it', !unlinked.length, unlinked.join());
  ok('on a phone the enquiry card comes before the write-up', LISTINGS.every((l) => { const h = listingPage(l); return h.indexOf('class="ldetail-ask"') > 0 && h.indexOf('class="ldetail-ask"') < h.indexOf('class="ldetail-text"'); }));
  // the opening hours: on every card, and the same to a buyer as to Google
  const { BRAND } = await import('../scripts/site-data.mjs');
  const clock = (h, m, half) => `${String((+h % 12) + (half === 'pm' ? 12 : 0)).padStart(2, '0')}:${m || '00'}`;
  const said = /^Open daily (\d+)(?::(\d+))? (am|pm)–(\d+)(?::(\d+))? (am|pm)$/.exec(BRAND.hours.join());
  ok('the hours printed are the hours Google is given', !!said && BRAND.openingHours.join() === `Mo-Su ${clock(said[1], said[2], said[3])}-${clock(said[4], said[5], said[6])}`, [BRAND.hours, BRAND.openingHours]);
  ok('every enquiry card gives the opening hours', LISTINGS.every((l) => listingPage(l).includes(`<li class="ask-hours">${BRAND.hours.join(', ')}</li>`)));
  // the figures strip: two figures and the price, never the price twice
  const strips = LISTINGS.map((l) => [l.slug, bandCells(l)]);
  const doubled = strips.filter(([, c]) => c.length !== 3 || c.some((x) => !x) || c.filter(([, u]) => u === 'M' || u === 'K').length > 1).map(([s]) => s);
  ok(`no figures strip gives the price twice (${strips.length})`, strips.length > 0 && !doubled.length, doubled.join());
  ok('no live listing describes itself as a web address', !LISTINGS.some((l) => /^\s*(https?:|www\.)\S+\s*$/.test(summaryOf(l))));
}

/* ---------- Google Analytics, the notice that asks first, and the privacy page (2026-12-31) ---------- */
{
  console.log('\nGoogle Analytics and privacy');
  const root = new URL('../', import.meta.url);
  const text = (f) => readFileSync(new URL(f, root), 'utf8');
  const { BRAND, LISTINGS } = await import('../scripts/site-data.mjs');
  const gen = await import('../scripts/build-pages.mjs');
  const src = text('assets/site.js');
  ok('the container is a Tag Manager one, or none at all', BRAND.tagManager === null || /^GTM-[A-Z0-9]{4,10}$/.test(BRAND.tagManager), String(BRAND.tagManager));
  const head = gen.headMeta('T', 'D');
  ok('the pages carry it only once there is one', head.includes('name="tag-manager"') === !!BRAND.tagManager);
  ok('Analytics is never added beside Tag Manager, which would count every visit twice',
    !['assets/site.js', 'scripts/build-pages.mjs', 'scripts/site-data.mjs', 'index.html', 'properties.html', 'developments.html', 'contact.html'].some((f) => /gtag\/js|["'`]G-[A-Z0-9]{6,}["'`]/.test(text(f))));
  ok('and the minified script is the one that was written', ['analytics-choice', 'generate_lead'].every((w) => src.includes(w) && text('assets/site.min.js').includes(w)));
  // the privacy page
  const page = typeof gen.privacyPage === 'function' ? gen.privacyPage() : '';
  ok('there is a privacy page, with his own contact details', page.includes(BRAND.phone) && page.includes(BRAND.email) && page.includes(BRAND.name));
  ok('it mentions Google Analytics only while the site can use it', page !== '' && /Google Analytics/.test(page) === !!BRAND.tagManager);
  ok('every page links to it', page !== '' && gen.footer().includes('href="privacy.html"'));
  ok('it is a page of ours like any other', /<h1[ >]/.test(page) && (page.match(/<h1[ >]/g) || []).length === 1 && page.includes('<link rel="canonical" href="https://evolvepearlestates.co.ke/privacy.html"'));
  // sizes: he types "129 - 133 sqm" and the page adds "m²" after it
  const { bareSize } = await import('../scripts/site-data.mjs');
  const size = (area, areaUnit = 'm²') => { const l = bareSize ? bareSize({ area, areaUnit, facts: [['3', 'BR', 'bedrooms'], [area, '', areaUnit]] }) : { facts: [[], []] }; return [l.area, l.areaUnit, ...l.facts[1]].join('|'); };
  ok('a size typed with its unit gives the unit once', size('129 - 133 sqm') === '129–133|m²|129–133||m²' && size('234 sqm - 320 sqm') === '234–320|m²|234–320||m²' && size('84.66- 126 sq. m') === '84.66–126|m²|84.66–126||m²');
  ok('and the unit he typed is the one believed', size('1,335 sqft') === '1,335|sqft|1,335||sqft' && size('0.25 acres') === '0.25|acres|0.25||acres' && size('1,500 sq ft') === '1,500|sqft|1,500||sqft');
  ok('a plain size, no size, or two units are left as they are', size('170') === '170|m²|170||m²' && size('—') === '—|m²|—||m²' && size('100 sqm (1,076 sqft)') === '100 sqm (1,076 sqft)|m²|100 sqm (1,076 sqft)||m²');
  ok('no live listing gives its unit twice', !LISTINGS.some((l) => /sq|m²|m2|acre/i.test(String(l.area || ''))), LISTINGS.filter((l) => /sq|m²|m2|acre/i.test(String(l.area || ''))).map((l) => l.slug).join());
  const floors = LISTINGS.map((l) => [l, /"floorSize":\{"@type":"QuantitativeValue","value":[\d.]+,"unitCode":"(\w+)"/.exec(gen.listingPage(l))]).filter(([, m]) => m);
  ok(`Google is given floor sizes in the unit the page shows (${floors.length})`, floors.length > 0 && floors.every(([l, m]) => m[1] === { 'm²': 'MTK', sqft: 'FTK', acres: 'ACR' }[l.areaUnit]), floors.filter(([l, m]) => l.areaUnit === 'm²' && m[1] !== 'MTK').length + ' wrong');
  // what Google's own checker asked for
  const mains = (html) => (html.match(/<main[ >]/g) || []).length === 1 && (html.match(/<\/main>/g) || []).length === 1;
  ok('every page marks its main part, once', LISTINGS.every((l) => mains(gen.listingPage(l))) && mains(page) && ['index.html', 'properties.html', 'developments.html', 'contact.html'].every((f) => mains(text(f))));
  ok('the note beside the enquiry form is not faded below a readable shade', !/\.lead-note\s*\{[^}]*opacity/.test(text('assets/components.css')));
}

// a write-up of any length appears (2027-01-01): a reveal that waits for a share of the element never
// fires on one taller than the screen divided by that share
{
  const text = (f) => readFileSync(new URL('../' + f, import.meta.url), 'utf8');
  const reveal = (f) => /\[data-reveal\][\s\S]{0,700}?threshold:\s*([\d.]+)\s*,\s*rootMargin/.exec(text(f));
  ok('a long write-up is not kept hidden for being long', ['assets/site.js', 'assets/site.min.js'].every((f) => { const m = reveal(f); return m && Number(m[1]) === 0; }));
}

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
