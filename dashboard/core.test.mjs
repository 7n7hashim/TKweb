/* Tests for the rules both runtimes share. These are the parts of the Cloudflare dashboard that
   can be proved on this machine: the listing factory, the slug rules, and the stateless session
   cookie the Worker depends on (the Node server keeps sessions in memory, so this code path is
   exercised nowhere else). The bindings themselves — Images, R2, KV, the GitHub commit — need a
   Cloudflare account and are not covered here.
   Run:  node dashboard/core.test.mjs   */
import { buildListing, slugify, signSession, verifySession, sameSecret, SHAPES, TYPES } from './core.mjs';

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
ok('beds always has a digit', /\d/.test(land.beds), land.beds);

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

console.log(`\n${pass} passed, ${fail} failed\n`);
process.exit(fail ? 1 : 0);
