/* ============================================================================================
   DASHBOARD CORE — everything that does not care whether it is running on Node or on a
   Cloudflare Worker: the image shapes, the slug rules, the listing factory, the field
   whitelist, and the stateless session cookie.

   dashboard/server.mjs (Node, local) and dashboard/worker.mjs (Cloudflare) both import this,
   so the rules a listing is built by cannot drift between the two.
   ============================================================================================ */

/* ---------- the shapes a listing photo is used at, matching optimize-images.mjs ---------- */
export const SHAPES = {
  cover:    { ratio: 3 / 2,        widths: [640, 1080, 1600], suffix: '' },
  gallery:  { ratio: 1080 / 920,   widths: [640, 1080],       suffix: '-g' },
  portrait: { ratio: 4 / 5,        widths: [480, 800],        suffix: '-p' },
};
export const WEBP = { quality: 78, effort: 5 };
export const AVIF = { quality: 52, effort: 5 };

/* Every resized file a photograph of W×H is cut into. The browser makes these before it uploads
   (crops() in public/app.js, from the same SHAPES, sent with the options), and the Worker holds
   what arrives to this list. Never upscaled: ladder steps wider than the crop are dropped. */
export function cropPlan(W, H) {
  const out = [];
  for (const [shape, { ratio, widths, suffix }] of Object.entries(SHAPES)) {
    const max = Math.round(Math.min(W, H * ratio));
    const ws = widths.filter((w) => w <= max);
    if (!ws.length) ws.push(max);
    for (const w of ws) out.push({ name: `${shape}-${w}`, shape, suffix, w, h: Math.round(w / ratio), format: 'image/webp' });
  }
  out.push({ name: 'og', shape: 'og', w: 1200, h: 630, format: 'image/jpeg' });
  return out;
}

/* The edit form's version, sent with every save and every photograph as `x-dash-form`. A tab opened
   before a fix goes on running the old script until it is refreshed, and version 1 wrote one
   listing's edits into others (wire() in public/app.js), so its saves are refused. Raise it here
   and in app.js together, and only for a fault like that: it makes everyone refresh. */
export const FORM_VERSION = '2';
export const STALE_FORM = 'Please refresh this page, then try again. The dashboard has been updated.';

/* ---------- shared rules ---------- */
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);

/* The only fields the dashboard is allowed to write. Never merge a request body blindly. */
// `amenities` and `units` are owned by applyEdit (cleaned, and routed to the field the
// generator reads), like `intro` and `price`; the servers copy only the rest straight across.
export const EDITABLE = ['name', 'status', 'position', 'title', 'intro', 'featured', 'images', 'alt', 'price', 'amenities', 'units', 'location', 'inDevelopments', 'stage', 'furnished', 'alsoAvailable', 'beds', 'baths', 'area', 'address'];
export const OWNED_BY_APPLY = ['name', 'position', 'title', 'intro', 'price', 'amenities', 'units', 'location', 'inDevelopments', 'stage', 'furnished', 'alsoAvailable', 'beds', 'baths', 'area', 'address'];

/* "Also available: 1, 2, 3 & 4 bedrooms" on the card (client's ask, 2026-12-24). He types the
   part after the colon, in his words; one line, and the label is ours, so a pasted
   "Also available:" is taken off rather than printed twice. Refused past 60 characters: the
   card is narrow, and a sentence there would push the name down. */
export const ALSO_MAX = 60;
export function cleanAlso(v) {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim().replace(/^also\s+available\s*[:\-–—]?\s*/i, '').replace(/\.$/, '').trim();
  if (!/[a-z0-9]/i.test(t)) return '';
  if (t.length > ALSO_MAX) throw new Error(`Keep "Also available" under ${ALSO_MAX} characters — it is ${t.length}.`);
  return t;
}

/* Ready or off plan (a sale), furnished or not (a let) — client's ask, 2026-12-24, for the menu
   bar's dropdowns. Blank means "not said": the website then reads his status line or write-up
   (stageOf / furnishOf in build-pages.mjs). Anything else typed is refused, not guessed at. */
export function cleanStage(v) {
  const t = String(v ?? '').trim().toLowerCase().replace(/[\s-]/g, '');
  if (!t) return null;
  if (t === 'ready' || t === 'offplan') return t;
  throw new Error('Choose Ready or Off plan.');
}
export function cleanFurnished(v) {
  const t = String(v ?? '').trim().toLowerCase();
  if (!t) return '';
  if (t === 'furnished' || t === 'unfurnished') return t === 'furnished' ? 'Furnished' : 'Unfurnished';
  throw new Error('Choose Furnished or Unfurnished.');
}

// The note that rides along in content.json, so whoever opens the file knows what it is and
// who writes it. It lives here because both runtimes have to write the same one: the Node
// server round-trips it with the file, but the Worker builds the object from KV, which starts
// empty — without this the first Publish from Cloudflare silently dropped it.
/* DETERMINISTIC JSON, so a Publish that changed nothing commits nothing.
   The Worker assembles the uploads manifest from KV with
   `Object.assign({}, ...recs)` over a list whose order is not guaranteed stable between
   calls, so the same 32 entries serialised in a different order every time. The client's
   Publish on 2026-12-18 produced a 40-line diff with zero value changes, plus an entirely
   empty commit for content.json — two commits and a site rebuild for nothing. Sorting keys
   on the way out makes the bytes depend only on the data. Arrays keep their order, which
   matters: `added` and `removed` are ordered. */
export function stableJson(value, indent = 1) {
  const sort = (v) => {
    if (Array.isArray(v)) return v.map(sort);
    if (v && typeof v === 'object') {
      return Object.fromEntries(Object.keys(v).sort().map((k) => [k, sort(v[k])]));
    }
    return v;
  };
  return JSON.stringify(sort(value), null, indent) + '\n';
}

export const CONTENT_NOTE =
  "Written by the dashboard (dashboard/server.mjs locally, dashboard/worker.mjs on Cloudflare). Hand edits are fine; keep it valid JSON. 'listings' holds per-slug overrides merged over the listings in site-data.mjs; 'added' holds whole listings created in the dashboard; 'removed' hides a slug from the site without deleting it.";

export { slugify };

/* A photograph's key (2026-12-25). The dashboard sends "<listing slug>-<file name>", and the old
   rule cut that at 60 characters. A laptop names its files "WhatsApp Image 2026-12-24 at
   12.20.15", so on a listing with a long slug the cut fell BEFORE the part that differs — every
   file in the batch got the same key, and all but the first were refused as "already a photo
   called…". The client hit it: one photograph per batch from the laptop. Now the head and the
   TAIL are kept (the tail is where file names differ), and `freeKey()` adds -2, -3… when a key
   is taken anyway (the same file name uploaded twice, an iPhone's "image.jpg"), so an upload is
   never refused for its name. Overwriting is still only on an explicit `overwrite=yes`. */
export function photoKey(raw) {
  const s = String(raw ?? '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  if (s.length <= 60) return s;
  return `${s.slice(0, 34).replace(/-$/, '')}-${s.slice(-25).replace(/^-/, '')}`;
}
export async function freeKey(key, taken) {
  if (!(await taken(key))) return key;
  for (let n = 2; n < 1000; n++) {
    const k = `${key.slice(0, 56).replace(/-$/, '')}-${n}`;
    if (!(await taken(k))) return k;
  }
  return `${key.slice(0, 48)}-${Date.now().toString(36)}`;
}

/* ---------- building a brand-new listing ----------
   The generator dereferences a lot of a listing without guarding, so a half-filled one breaks
   the build rather than rendering oddly. This fills EVERY field it reads, from the handful the
   form actually asks for. Anything derived is marked so, and the agency can edit it afterwards
   like any other listing. */
/* LOCATION_KEYS has to stay in step with LOCATIONS in site-data.mjs: a key missing here cannot
   be chosen in the form, and buildListing falls back to westlands, so a listing is quietly
   filed in the wrong area. Parklands went onto the site on 2026-12-11 and was missed here. */
// A-Z, because the menu is now 21 long (client's list, 2026-12-21) and a buyer's area is easier
// to find in order than in the order they were added.
// Ruaka and Thigiri added 2026-12-24 (client's ask): three listings had been filed under
// Westlands because neither was on the menu.
export const LOCATION_KEYS = ['athi-river', 'gigiri', 'kabete', 'karen', 'kiambu', 'kikuyu', 'kikuyu-kamangu', 'kileleshwa', 'kilimani', 'kitengela', 'kitisuru', 'langata', 'lavington', 'loresho', 'lower-kabete', 'mombasa-road', 'mtwapa', 'mugutha', 'ngong', 'ngong-road', 'nyali', 'parklands', 'riverside', 'rongai-gitaka', 'ruaka', 'ruiru', 'runda', 'sabaki', 'south-b', 'south-c', 'syokimau', 'tatu-city', 'thigiri', 'upper-hill', 'utawala', 'valley-arcade', 'vipingo', 'westlands'];

/* The area, changed after creation. Refused unless it is on the menu: a key the site does not
   know has no label, no blurb and no filter, and buildListing's fall-back to westlands is
   exactly how three listings ended up there unannounced. */
export function cleanLocation(v) {
  const k = String(v ?? '').trim();
  if (!LOCATION_KEYS.includes(k)) throw new Error('Choose the area from the list.');
  return k;
}
const placeName = (k) => k.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());

/* What a listing IS, in the words a Nairobi agent uses. Two separate jobs ride on this list,
   and they do not want the same granularity:
     - `label`/`plural` is what gets PRINTED on the page ("Bungalow in Karen",
       "Villas · Kitisuru", the Type row in the spec table), so it can be as fine as the
       client's own vocabulary.
     - the properties-page FILTER folds every one of these into one of five buckets, through
       typeKey() in build-pages.mjs. Someone searching for a house wants the maisonettes and
       the bungalows in the same result, not five near-identical pills — and the filter only
       ever offers buckets that have stock, so a long list here cannot produce a dead option.
   ADD A TYPE HERE AND YOU MUST GIVE typeKey() A WORD TO CATCH IT BY, or it silently filters as
   an apartment. `category` (residential | commercial | land) is a third thing again: it picks
   the FAQ answers, "Plot size" vs "Floor area", and whether the spec strip shows bedrooms.
   `bucket` is that declared filing, and core.test.mjs holds typeKey() to it. */
export const TYPES = {
  apartment: { label: 'Apartment', plural: 'Apartments', category: 'residential', bucket: 'apartment' },
  studio: { label: 'Studio apartment', plural: 'Studio apartments', category: 'residential', bucket: 'apartment' },
  penthouse: { label: 'Penthouse', plural: 'Penthouses', category: 'residential', bucket: 'penthouse' },
  maisonette: { label: 'Maisonette', plural: 'Maisonettes', category: 'residential', bucket: 'house' },
  townhouse: { label: 'Townhouse', plural: 'Townhouses', category: 'residential', bucket: 'house' },
  villa: { label: 'Villa', plural: 'Villas', category: 'residential', bucket: 'house' },
  bungalow: { label: 'Bungalow', plural: 'Bungalows', category: 'residential', bucket: 'house' },
  mansion: { label: 'Mansion', plural: 'Mansions', category: 'residential', bucket: 'house' },
  house: { label: 'House', plural: 'Houses', category: 'residential', bucket: 'house' },
  office: { label: 'Office', plural: 'Offices', category: 'commercial', bucket: 'office' },
  shop: { label: 'Shop', plural: 'Shops', category: 'commercial', bucket: 'office' },
  warehouse: { label: 'Warehouse', plural: 'Warehouses', category: 'commercial', bucket: 'office' },
  land: { label: 'Land', plural: 'Land', category: 'land', bucket: 'land' },
};

/* The price box asks for a figure in millions ("18.2"), because that is how every listing in
   site-data.mjs is written and how BUDGETS compares them. A client types the price they know:
   13800000. That went through as num 13800000 with unit M, so the page read "KES 13800000 M"
   and the budget filter put it above every band. Nobody lists 1000M (a trillion shillings) or
   1000K, so a figure that large is plainly shillings — convert it rather than take it at face
   value. A rental typed as 250000 lands on 250K the same way. */
const tidy = (v) => String(Number(v.toFixed(3)));

/* The figures in what was typed, one by one. They used to be run together: every character that was
   not a digit or a dot was thrown away first, so "8.8M – 9.7M" was read as 8.89.7 and "12M – 12.9M"
   as 1212.9, which went live as KES 1.213K (2027-01-02); "12,5M" became 125M. A comma or a space is a
   thousands mark only when exactly three digits follow it; any other comma is his decimal point. */
const closeUp = (s) => String(s ?? '').replace(/(\d)[ \u00a0](?=\d{3}(?!\d))/g, '$1');
const figure = (s) => parseFloat(s.replace(/,(?=\d{3}(?!\d))/g, '').replace(',', '.'));
const firstFigure = (s) => { const m = closeUp(s).match(/\d[\d.,]*|\.\d+/); return m ? figure(m[0]) : NaN; };

export function normalisePrice(numRaw, unitRaw) {
  const n = firstFigure(numRaw);
  if (!(n > 0)) return null;
  const asked = ['M', 'K', ''].includes(unitRaw) ? unitRaw : 'M';
  if (n >= 1000) return n >= 1e6 ? { num: tidy(n / 1e6), unit: 'M' } : { num: tidy(n / 1e3), unit: 'K' };
  return { num: tidy(n), unit: asked };
}

/* Keep a lead line short enough to serve as a meta description and a card summary. */
const clip = (s, max) => (s.length <= max ? s : `${s.slice(0, max).replace(/\s+\S*$/, '')}…`);

/* One description box, two fields on the page: `intro` is the first line, `about` the rest. The
   listing page prints both, so they must never be the same text. Both are kept WHOLE: a first
   paragraph past 240 characters used to lose its end here, before it was ever saved. The
   generator shortens it where a short line is wanted (summaryOf() in build-pages.mjs). Shared by
   create and edit — if only create knew this rule, editing a listing would put the advert back
   the way it was. */
export function describe(text, fallback) {
  // a line needs a letter or a digit to be worth printing: a pasted advert leaves behind
  // stray bullets and separators ("-", "—", "***") that would otherwise become paragraphs
  const lines = String(text || '').split(/\r?\n/).map((x) => x.trim()).filter((x) => /[\p{L}\p{N}]/u.test(x));
  if (!lines.length) return { intro: fallback, about: [] };
  return { intro: lines[0], about: lines.slice(1) };
}

/* The page headline the client writes himself (2026-12-22: "Can we have a slot for a headline
   when creating listings" — "Syokimau studio, 1beds, 2beds, 3 beds and 4 beds for sale"). It
   becomes the listing page's H1 and leads its <title>; left blank, the generator writes one
   from the bedrooms, type, purpose and area, as before. Not `headline`: that name is already
   the two-part heading of the "welcome" section further down the page.
   Kept as he typed it — one line, spaces tidied, no full stop at the end (it is a heading). A
   Google result shows ~60 characters of a title, so past 110 it is refused, not cut. */
/* The dashboard lists newest first, the way the site does (site-data.mjs, LISTINGS): what he
   created, latest at the top, then the hand-authored listings in their own order. `added` is
   in creation order in both runtimes, which is what makes its reverse "newest first". */
export function newestFirst(all, added) {
  const at = new Map((added || []).map((l, i) => [l.slug, i]));
  const mine = all.filter((l) => at.has(l.slug)).sort((a, b) => at.get(b.slug) - at.get(a.slug));
  return [...mine, ...all.filter((l) => !at.has(l.slug))];
}

/* POSITION (2026-12-23, the user's call: "keep numbers to show which listings go first").
   Optional. A listing with a number shows ahead of every listing without one, lowest first;
   the rest stay newest first. Two listings given the same number keep their newest-first order
   between them, so a clash never breaks anything — it just ties. Blank clears it.
   site-data.mjs ranks LISTINGS by the same rule; it cannot import this file (the deploy drops
   dashboard/), so core.test.mjs holds the two to each other. */
export function cleanPosition(v) {
  const t = String(v ?? '').trim();
  if (!t) return null;
  if (!/^\d{1,3}$/.test(t) || Number(t) < 1) throw new Error('Give the position as a whole number — 1 shows first. Leave it blank to go by newest.');
  return Number(t);
}
export const rankOf = (l) => (Number.isInteger(l.position) && l.position > 0 ? l.position : Infinity);
// a stable sort, so equal ranks (and every unnumbered listing) keep the order they came in
export const byPosition = (list) => [...list].sort((a, b) => (rankOf(a) === rankOf(b) ? 0 : rankOf(a) - rankOf(b)));

export const TITLE_MAX = 110;
export function cleanTitle(v) {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim().replace(/[.\s]+$/, '');
  if (!/[\p{L}\p{N}]/u.test(t)) return '';
  if (t.length > TITLE_MAX) throw new Error(`Keep the headline under ${TITLE_MAX} characters — it is ${t.length}.`);
  return t;
}

/* Amenities arrive as one box, a line each, usually pasted from an advert — so leading bullets,
   ticks and dashes are stripped, blank and punctuation-only lines dropped, repeats removed.
   A development keeps them in `amenities` and a property in `features`: that is what the
   generator reads for each (amenityFeature in JSON-LD, the amenities band on the page). */
export function cleanAmenities(v) {
  const lines = Array.isArray(v) ? v : String(v || '').split(/\r?\n/);
  const out = [];
  for (const raw of lines) {
    const x = clip(String(raw || '').replace(/^[\s\-–—•*·▪●◦✓✔✅☑️]+/u, '').replace(/\s+/g, ' ').trim(), 80);
    if (/[\p{L}\p{N}]/u.test(x) && !out.some((y) => y.toLowerCase() === x.toLowerCase())) out.push(x);
  }
  return out.slice(0, 40);
}
export const amenityField = (l) => (l.kind === 'development' ? 'amenities' : 'features');

/* Unit types on a PROPERTY: a building with more than one kind of home to let or sell
   (Muthangari: a 2-bedroom at 120K and a 3-bedroom + DSQ at 150K). Each row is a type, size
   and price. The price is normalised into the shape the generator's budget filter parses —
   "KES 120K a month" — because priceRange() reads the digits and the K/M off the string, and
   "KES 120,000/month" would read as 120,000 MILLION. A bare number is read in the listing's
   own currency scale: thousands for a let, millions for a sale. A row with no type is dropped;
   a row with a type and a price that is not a number is refused, not guessed at.
   Developments keep their hand-authored unit tables (floor plans, availability) — this never
   writes one. */
export function cleanUnits(v, purpose) {
  const rent = purpose === 'rent';
  const rows = Array.isArray(v) ? v : [];
  const out = [];
  for (const r of rows.slice(0, 12)) {
    const name = clip(String((r && r.name) || '').replace(/\s+/g, ' ').trim(), 60);
    if (!/[\p{L}\p{N}]/u.test(name)) continue;
    const size = clip(String((r && r.size) || '').replace(/\s+/g, ' ').trim(), 40);
    const rawPrice = String((r && r.price) || '').trim();
    let price = '';
    if (/\d/.test(rawPrice)) {
      // one price, or a range ("8.8M – 9.7M"), which is kept as a range
      const FIG = String.raw`(\d[\d.,]*|\.\d+)(?:\s*(k|thousand|mn|million|m)\b)?`;
      const [, a, ua, b, ub] = new RegExp(`${FIG}(?:\\s*(?:/=|(?:kshs?|kes|shs?)\\b\\.?))?(?:\\s*(?:-|–|—|to\\b)\\s*(?:(?:kshs?|kes|shs?)\\b\\.?\\s*)?${FIG})?`, 'i').exec(closeUp(rawPrice)) || [];
      const unitOf = (u) => (!u ? '' : /^(k|t)/i.test(u) ? 'K' : 'M');
      const usual = rent ? 'K' : 'M';
      const read = (n, u) => { const p = n && normalisePrice(n, u || usual); return p && checkSale(p, purpose, `"${name}"`); };
      const low = read(a, unitOf(ua) || unitOf(ub));
      if (!low) throw new Error(`Give the price for "${name}" as a number, for example ${rent ? '120,000' : '8.6M'}.`);
      const high = read(b, unitOf(ub) || unitOf(ua));
      const range = high && shillings(high) > shillings(low);
      price = `KES ${low.num}${low.unit}${range ? ` – ${high.num}${high.unit}` : ''}${rent ? ' a month' : ''}`;
    } else if (rawPrice) {
      throw new Error(`Give the price for "${name}" as a number, for example ${rent ? '120,000' : '8.6M'}.`);
    }
    out.push({ name, ...(size ? { size } : {}), ...(price ? { price } : {}) });
  }
  return out;
}

/* Nothing is sold for less than this, so a smaller figure is a slip (a K for an M, usually). It is
   refused while he can still see it: one such price puts "homes from KES 0.001M" on other pages. */
const LEAST_SALE = 50000;
const shillings = (p) => Number(p.num) * ({ M: 1e6, K: 1e3 }[p.unit] || 1);
export function checkSale(p, purpose, what) {
  if (purpose !== 'rent' && p.unit && shillings(p) < LEAST_SALE) {
    throw new Error(`The price for ${what} comes out as KES ${Math.round(shillings(p)).toLocaleString('en-US')}. Check it: millions are typed like 12.5M.`);
  }
  return p;
}

/* BEDROOMS, BATHROOMS, SIZE AND ROAD (the user's yes, 2027-01-02). They could be set when a
   listing was created and never again, so "5`" bathrooms and a 4 bedroom filed as 5 stayed up
   until we changed them by hand. One set of rules for both forms. Blank is allowed and prints
   "on request"; a nought is a blank. */
export function cleanCount(v, what) {
  const t = String(v ?? '').trim().replace(/\b(?:bed|bath)(?:room)?s?\b/gi, '').replace(/[`'’.,\s]+$/, '').trim();
  if (!t || /^(?:0|—|-|studio)$/i.test(t)) return '';
  const m = /^(\d{1,2})(?:\s*(?:-|–|—|&|to|and)\s*(\d{1,2}))?$/i.exec(t);
  const [a, b] = m ? [Number(m[1]), m[2] ? Number(m[2]) : 0] : [0, 0];
  if (!a || a > 30 || b > 30 || (b && b <= a)) throw new Error(`Give the ${what} as a number, for example 3, or 2-3. Leave it blank if you do not know.`);
  return b ? `${a}–${b}` : String(a);
}
export const AREA_MAX = 40;
export function cleanArea(v) {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (!t || /^(?:0|—|-)$/.test(t)) return '';
  if (!/\d/.test(t) || t.length > AREA_MAX) throw new Error('Give the size as a number, for example 120, or 95 - 126. Leave it blank if you do not know.');
  return t;
}
export const ADDRESS_MAX = 90;
export function cleanAddress(v, location) {
  const t = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (!/[\p{L}\p{N}]/u.test(t)) return `${placeName(location)}, Nairobi`;
  if (t.length > ADDRESS_MAX) throw new Error(`Keep the road under ${ADDRESS_MAX} characters — it is ${t.length}.`);
  return t;
}
/* The figures strip: a figure we were not given says so rather than showing a nought. */
const fig = (v, one, many, unitLabel = '') => (v ? [v, unitLabel, v === '1' ? one : many] : ['—', '', `${many} on request`]);
const sizeFact = (area) => (area ? [area, '', 'm²'] : ['—', '', 'area on request']);
const roomFacts = (l) => [fig(l.beds, 'bedroom', 'bedrooms', 'BR'), fig(l.baths, 'bathroom', 'bathrooms'), sizeFact(l.area)];

/* What the edit form needs to show a listing's write-up, amenities and unit types. Both
   runtimes send exactly this, so the form is assembled from fields BOTH of them send. */
// old listings hold '0' and '—' for a figure nobody gave
const cleanQuietly = (v) => (/^(?:0|—)?$/.test(String(v ?? '').trim()) ? '' : String(v));
export const editorFields = (l) => ({
  position: Number.isInteger(l.position) ? l.position : null,
  title: l.title || '',
  about: Array.isArray(l.about) ? l.about : [],
  amenities: (l[amenityField(l)] || []),
  units: l.kind === 'development' ? null : (l.units || []),
  // a development is always on the Developments page; a property is there only when ticked
  inDevelopments: l.kind === 'development' ? null : !!l.inDevelopments,
  stage: l.stage || null,
  alsoAvailable: l.alsoAvailable || '',
  // only on a listing created here: the copy of a hand-authored one names its figures in sentences
  home: l.createdInDashboard ? {
    rooms: l.category === 'residential',
    beds: cleanQuietly(l.beds), baths: cleanQuietly(l.baths),
    area: cleanQuietly(l.area) && `${l.area}${l.areaUnit && l.areaUnit !== 'm²' ? ` ${l.areaUnit}` : ''}`,
  } : null,
  furnished: /^(un)?furnished$/i.test(String(l.furnished || '')) ? (l.furnished.toLowerCase() === 'furnished' ? 'Furnished' : 'Unfurnished') : '',
});

/* The fields an edit writes, cleaned, for the overrides layer (a hand-authored listing).
   Mirrors applyEdit so a base listing and a created one take the same edit the same way. */
export function overrideFields(listing, patch) {
  const out = {};
  if (patch.title !== undefined) out.title = cleanTitle(patch.title);
  if (patch.position !== undefined) out.position = cleanPosition(patch.position);
  if (patch.intro !== undefined) {
    const { intro, about } = describe(patch.intro, listing.intro);
    out.intro = intro; out.about = about;
  }
  if (patch.amenities !== undefined) out[amenityField(listing)] = cleanAmenities(patch.amenities);
  if (patch.units !== undefined && listing.kind !== 'development') out.units = cleanUnits(patch.units, listing.purpose);
  if (patch.inDevelopments !== undefined && listing.kind !== 'development') out.inDevelopments = patch.inDevelopments === true;
  if (patch.stage !== undefined) out.stage = cleanStage(patch.stage);
  if (patch.alsoAvailable !== undefined) out.alsoAvailable = cleanAlso(patch.alsoAvailable);
  if (patch.furnished !== undefined) out.furnished = cleanFurnished(patch.furnished);
  if (patch.location !== undefined) {
    out.location = cleanLocation(patch.location);
    // the welcome heading buildListing wrote ("… in Westlands.") follows the area; one the
    // agency or we wrote by hand is left alone
    const h = listing.headline;
    if (Array.isArray(h) && listing.location && h[1] === `in ${placeName(listing.location)}.`) {
      out.headline = [h[0], `in ${placeName(out.location)}.`];
    }
    // and so does the address buildListing wrote, which is printed on every card: a villa moved to
    // Lavington went on saying "westlands, Nairobi" (2027-01-02)
    if (listing.location && String(listing.address || '').toLowerCase() === `${placeName(listing.location)}, Nairobi`.toLowerCase()) {
      out.address = `${placeName(out.location)}, Nairobi`;
    }
  }
  return out;
}

export function buildListing(form, existingSlugs) {
  const name = String(form.name || '').trim();
  if (!name) throw new Error('Give the property a name.');

  const typeKey = TYPES[form.type] ? form.type : 'apartment';
  const t = TYPES[typeKey];
  const kind = form.kind === 'development' ? 'development' : 'property';
  const purpose = form.purpose === 'rent' ? 'rent' : 'sale';
  /* A let is a short stay or a home — the two filter separately on the properties page, so a
     rental says which it is. Sales carry no term. Defaults to a long let, which is what an
     agency means by "to let" unless it says otherwise. */
  const term = purpose === 'rent' ? (form.term === 'short' ? 'short' : 'long') : null;
  const location = LOCATION_KEYS.includes(form.location) ? form.location : 'westlands';

  let slug = slugify(name);
  if (!slug) throw new Error('That name has no letters or numbers in it.');
  let n = 2; const base = slug;
  while (existingSlugs.includes(slug)) slug = `${base}-${n++}`;

  const priced = normalisePrice(form.priceNum, form.priceUnit);
  if (!priced) throw new Error('Give the price as a number, for example 18.2.');
  const { num, unit } = checkSale(priced, purpose, 'this property');
  // A label that is only digits is the price typed again, not a label — "13800000" is not
  // something to print on a page. Build the real one instead.
  const given = String(form.priceLabel || '').trim();
  const label = given && !/^[\d.,\s]*$/.test(given)
    ? given
    : `KES ${num}${unit}${purpose === 'rent' ? ' a month' : ''}`;

  /* A FIGURE THE CLIENT LEFT BLANK IS STORED BLANK. These used to fall back to '0' and '—',
     which are truthy, so every `l.beds ? …` guard in the generator let them through as if they
     were real: PineCrest went live with "0 BR bedrooms · 0 bathrooms" on its card, a Bedrooms
     row saying 0, JSON-LD telling Google it had none, and the buyer's guide offering "0 beds
     in Kilimani". A zero is a claim about the home; a blank is an admission we were not told.
     The generator also guards against the old values, for listings already written. */
  const beds = cleanCount(form.beds, 'bedrooms');
  const baths = cleanCount(form.baths, 'bathrooms');
  const area = cleanArea(form.area);
  /* A client pastes the whole WhatsApp advert into the description box: a lead line, then the
     unit list, the payment plan and the amenities, one per line. Held as a single string it
     lost every break on the page and ran together into one block — and because `about` was a
     copy of `intro`, and the listing page prints both, the whole advert appeared twice. So the
     first line leads and the rest become paragraphs, with nothing repeated. */
  const { intro, about } = describe(
    form.intro,
    `${t.label} ${purpose === 'rent' ? 'to let' : 'for sale'} in ${location.replace(/-/g, ' ')}, Nairobi.`,
  );

  // three figures for the spec strip; land and offices have no bedrooms to show
  const facts = t.category === 'residential'
    ? roomFacts({ beds, baths, area })
    : [sizeFact(area), ['', '', t.label], [num, unit, purpose === 'rent' ? 'a month' : 'asking']];

  const l = {
    slug, kind, name,
    purpose, type: kind === 'development' ? t.plural : t.label,
    category: t.category,
    location,
    address: cleanAddress(form.address, location),
    status: String(form.status || '').trim() || (purpose === 'rent' ? (term === 'short' ? 'Short-term let' : 'To let') : 'For sale'),
    ...(term ? { term } : {}),
    featured: !!form.featured,
    ref: String(form.ref || '').trim().toUpperCase() || `EP-${String(Date.now()).slice(-5)}`,
    ...(cleanTitle(form.title) ? { title: cleanTitle(form.title) } : {}),
    ...(purpose === 'sale' && cleanStage(form.stage) ? { stage: cleanStage(form.stage) } : {}),
    ...(cleanAlso(form.alsoAvailable) ? { alsoAvailable: cleanAlso(form.alsoAvailable) } : {}),
    // Position on the create form too (2026-12-25: "he says no position tab" — it was only on
    // the edit form, which he never reaches while adding a listing)
    ...(cleanPosition(form.position) ? { position: cleanPosition(form.position) } : {}),
    ...(purpose === 'rent' && cleanFurnished(form.furnished) ? { furnished: cleanFurnished(form.furnished) } : {}),
    intro,
    // the listing page sets the second part in heavy weight, so it needs two
    headline: [name.split(/[,—–-]/)[0].trim() || name, `in ${location.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}.`],
    about,
    price: { label, num, unit, note: purpose === 'rent' ? 'a month' : 'asking price', ...(kind === 'development' ? { from: true } : {}) },
    beds, baths, area, areaUnit: 'm²',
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


/* Applied when the dashboard edits a listing it created. Those live in content.json under
   `added` and are edited in place, so an edit has to honour the same two rules a create does:
   a pasted advert is split into a lead and a body, and a price typed in shillings becomes
   millions. Without this, editing a listing would undo what creating it got right. */
/* A listing's name, from the create form or the Name box. */
export const NAME_MAX = 90;
export function cleanName(v) {
  const name = String(v ?? '').replace(/\s+/g, ' ').trim();
  if (!/[\p{L}\p{N}]/u.test(name)) throw new Error('Give the property a name.');
  if (name.length > NAME_MAX) throw new Error(`Keep the name under ${NAME_MAX} characters.`);
  return name;
}

export function applyEdit(listing, patch) {
  // read before anything is written, so a refused figure leaves the listing as it was
  const rooms = listing.category === 'residential';
  const home = {
    ...(rooms && patch.beds !== undefined ? { beds: cleanCount(patch.beds, 'bedrooms') } : {}),
    ...(rooms && patch.baths !== undefined ? { baths: cleanCount(patch.baths, 'bathrooms') } : {}),
    // a figure with no unit is square metres; site-data's bareSize() reads any unit he types
    ...(patch.area !== undefined ? { area: cleanArea(patch.area), areaUnit: 'm²' } : {}),
  };
  /* Only a listing created in the dashboard can be renamed: the copy of a hand-authored one names
     it in its sentences. The web address keeps the first name, because Google and anyone he sent
     the link to already have it. */
  if (patch.name !== undefined) {
    const name = cleanName(patch.name);
    // the welcome heading buildListing wrote starts with the name; one written by hand is left alone
    if (Array.isArray(listing.headline) && listing.headline[0] === listing.name) listing.headline = [name, ...listing.headline.slice(1)];
    listing.name = name;
  }
  Object.assign(listing, overrideFields(listing, patch), home);
  if (patch.address !== undefined) listing.address = cleanAddress(patch.address, listing.location);
  if (Object.keys(home).length && Array.isArray(listing.facts)) {
    const facts = rooms ? roomFacts(listing) : [sizeFact(listing.area), ...listing.facts.slice(1)];
    // a size he did not touch keeps the unit it has
    listing.facts = facts.map((x) => (x[0] === listing.area && x[2] === 'm²' ? [x[0], x[1], listing.areaUnit || 'm²'] : x));
  }
  if (patch.price) {
    const priced = normalisePrice(patch.price.num ?? listing.price.num, patch.price.unit ?? listing.price.unit);
    if (priced) {
      checkSale(priced, listing.purpose, 'this property');
      const given = String(patch.price.label ?? '').trim();
      listing.price = {
        ...listing.price,
        num: priced.num,
        unit: priced.unit,
        label: given && !/^[\d.,\s]*$/.test(given)
          ? given
          : `KES ${priced.num}${priced.unit}${listing.purpose === 'rent' ? ' a month' : ''}`,
      };
      // the spec strip on a non-residential listing prints the price as its third figure
      if (Array.isArray(listing.facts) && listing.category !== 'residential' && listing.facts[2]) {
        listing.facts[2] = [priced.num, priced.unit, listing.facts[2][2]];
      }
    }
  }
  return listing;
}

/* ---------- one save from the edit form ----------
   Written into content.json's shape (`c`), the same way in both runtimes. A listing made in the
   dashboard is edited in place; a hand-authored one (`base`) gets an entry in the overrides layer.
   Returns what it changed, or null when there is no such listing. */
export function saveEdit(c, patch, base) {
  const mine = c.added.find((l) => l.slug === patch.slug);
  if (!mine && !base) return null;
  const into = mine || { ...(c.listings[patch.slug] || {}) };
  for (const f of EDITABLE) {
    // the fields applyEdit / overrideFields clean are theirs; an override keeps `price` as sent
    if (patch[f] === undefined || (OWNED_BY_APPLY.includes(f) && (mine || f !== 'price'))) continue;
    into[f] = f === 'alt' ? { ...into.alt, ...patch.alt }
      : f === 'images' ? keepUnseen(into.images || (base && base.images), patch.images, patch.seen)
      : patch[f];
  }
  if (mine) return applyEdit(mine, patch);
  c.listings[patch.slug] = Object.assign(into, overrideFields({ ...base, ...into }, patch));
  return into;
}

/* ---------- photographs onto a listing (2026-12-28) ----------
   The server puts each photograph on its listing as it arrives. The page used to upload a whole
   batch and then name it in one save at the end, so when that save was refused, or the tab was
   closed, every photograph was in the library and on no listing: he sent the same eleven three
   times. The first becomes the main one; the rest join the gallery as their gallery crop.
   Returns the listing's photographs, or null when there is no such listing. */
export function attachPhoto(c, slug, key, base) {
  const mine = c.added.find((l) => l.slug === slug);
  if (!mine && !base) return null;
  const was = (mine || c.listings[slug] || {}).images || (base && base.images) || {};
  const gallery = [...(was.gallery || [])];
  if ([was.cover, ...gallery].some((k) => k === key || k === `${key}-g`)) return was;   // already on it
  if (was.cover) gallery.push(`${key}-g`);
  const images = { ...was, cover: was.cover || key, gallery };
  if (mine) mine.images = images; else c.listings[slug] = { ...(c.listings[slug] || {}), images };
  return images;
}

/* The form sends the whole set of photographs, and `seen`: every one it has shown. A photograph
   on the listing that the form never showed (still going up, or added from another phone) cannot
   have been taken off in it, so it stays. */
export function keepUnseen(was, sent, seen) {
  if (!Array.isArray(seen)) return sent;
  const known = new Set([...seen, sent.cover, ...(sent.gallery || [])]);
  const late = [was && was.cover, ...((was && was.gallery) || [])].filter((k) => k && !known.has(k));
  if (!late.length) return sent;
  const cover = sent.cover || late.shift();
  return { ...sent, cover, gallery: [...(sent.gallery || []), ...late] };
}

/* ---------- stateless sessions ----------
   The Node server can keep sessions in a Set because it is one process. A Worker cannot: each
   request may hit a different isolate, and isolates are evicted freely. So the cookie carries
   its own proof — "<expiry>.<HMAC(expiry)>" — and any isolate can check it with the secret.
   Same function both sides, so signing out and expiry behave identically. */
const enc = new TextEncoder();

const b64url = (bytes) => btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function hmac(secret, msg) {
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  return b64url(await crypto.subtle.sign('HMAC', key, enc.encode(msg)));
}

export async function signSession(secret, ttlSeconds = 60 * 60 * 12) {
  const exp = String(Date.now() + ttlSeconds * 1000);
  return `${exp}.${await hmac(secret, exp)}`;
}

export async function verifySession(secret, token) {
  if (!token || !token.includes('.')) return false;
  const [exp, sig] = token.split('.');
  if (!/^\d+$/.test(exp) || Number(exp) < Date.now()) return false;
  const want = await hmac(secret, exp);
  // constant-time compare, so a wrong signature cannot be guessed a character at a time
  if (sig.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < sig.length; i++) diff |= sig.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

/* Comparing the password itself, same idea. */
export function sameSecret(a, b) {
  const x = String(a), y = String(b);
  if (x.length !== y.length) return false;
  let diff = 0;
  for (let i = 0; i < x.length; i++) diff |= x.charCodeAt(i) ^ y.charCodeAt(i);
  return diff === 0;
}

/* ---------- one record per photograph ----------
   A single upload writes FOUR manifest entries: the cover (the key itself), the gallery crop
   (-g), the portrait crop (-p) and the share card (-og). The Cloudflare dashboard used to keep
   all of them in one KV record holding the whole manifest, read at the start of an upload and
   written back at the end — with several seconds of resizing in between. Two uploads that
   overlapped therefore both read the old manifest and the second one's write threw the first
   one's four entries away. That is not theoretical: on 2026-12-17 a Publish committed a
   content.json naming eight PineCrest photographs against a manifest holding five, and the
   site would not build at all until the generator was taught to skip a frame it cannot find.
   Uploading a batch is exactly the thing that provokes it, so grouping the manifest by
   photograph — one KV record per upload, touched by nothing else — comes before batch upload
   rather than after it.
   The file committed to the repo is unchanged: build-pages.mjs still reads one flat object. */
export const PHOTO_PREFIX = 'photo:';

/* Which photograph an entry belongs to. The suffixes come from SHAPES, so this cannot drift
   from what ingest() writes. An entry is only reassigned to a shorter name when that name is
   itself in the manifest — a cover entry always is, so "x-g" joins "x" only when "x" exists,
   and a photograph genuinely named "holiday-g" keeps its own record. */
export const photoOf = (name, manifest) => {
  const base = name.replace(/-og$/, '').replace(/-[gp]$/, '');
  return base !== name && manifest[base] ? base : name;
};

/* Split a flat manifest into { photoKey: { entry: …, entry-g: …, … } }. Used once, to move the
   existing manifest off the single shared record. */
export function photoRecords(manifest) {
  const out = {};
  for (const [name, entry] of Object.entries(manifest)) {
    const k = photoOf(name, manifest);
    (out[k] ||= {})[name] = entry;
  }
  return out;
}
