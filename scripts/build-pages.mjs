/* Builds the site's repeated parts from scripts/site-data.mjs:
 *
 *   • writes one listing-<slug>.html per listing (property or development) and one
 *     agent-<slug>.html per agent — these pages carry no inline <style>; their CSS is
 *     assets/components.css + assets/listing-sections.css
 *   • injects the shared head, header, footer, cards, search options, stats and contact details
 *     into the hand-written pages, between <!-- GEN:name --> … <!-- /GEN:name --> markers
 *   • points every wa.me / tel: / mailto: link on the hand-written pages at BRAND's details
 *
 * One data file, one template: a price can never say one thing on a card and another on the
 * listing it opens. Run after editing site-data.mjs:  node scripts/build-pages.mjs
 */
import { readFileSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';
import {
  BRAND, AGENT, LOCATIONS, REGIONS, AREAS, LISTINGS, DEVELOPMENTS, SHOWCASE, PROPERTIES, PAGES, BUDGETS, TESTIMONIALS,
  waLink, count,
} from './site-data.mjs';
import { planSvg } from './floor-plans.mjs';

const V = 'ep25'; // cache-buster on every asset ref — bump when assets change

/* ---------- small helpers ---------- */
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
// Two image sources, merged. `brand_assets/optimized` is written by optimize-images.mjs from
// JOBS; `brand_assets/uploads` is written by the dashboard when the agency uploads a photo.
// They are kept apart because optimize-images.mjs deletes every file in ITS folder that it did
// not write — an upload living there would vanish on the next run. Each entry carries its own
// `dir`, so a photo's origin never has to be guessed downstream.
const readManifest = (dir) => {
  try { return JSON.parse(readFileSync(`brand_assets/${dir}/manifest.json`, 'utf8')); }
  catch { return {}; }
};
const tag = (man, dir) => Object.fromEntries(Object.entries(man).map(([k, v]) => [k, { ...v, dir }]));
const MANIFEST = { ...tag(readManifest('optimized'), 'optimized'), ...tag(readManifest('uploads'), 'uploads') };
// `base` lets a manifest entry live somewhere other than this repo — it is what the Cloudflare
// dashboard writes, pointing at the R2 bucket the photographs are served from, so the uploads
// never have to be committed. Local uploads have no base and resolve to a repo path as before.
const imgPath = (im, w) => (im.base
  ? `${String(im.base).replace(/\/$/, '')}/${im.slug}-${w}.webp`
  : `brand_assets/${im.dir || 'optimized'}/${im.slug}-${w}.webp`);
/* ONE PHOTOGRAPH, SEVERAL CROPS: "x" is the full frame, "x-g" the gallery crop, "x-p" the tall
   one. Choosing a gallery photograph as the main one in the dashboard stores the crop it was
   shown as, so fourteen listings led with the small 1080px crop and shared a link with no
   proper share card (2026-12-28). The main photograph is always read back in full, and a
   description written against any crop belongs to them all. */
const photoOf = (n) => String(n).replace(/-[gp]$/, '');
export const coverOf = (l) => (MANIFEST[photoOf(l.images.cover)] ? photoOf(l.images.cover) : l.images.cover);
export const altOf = (l, name) => {
  const a = (l && l.alt) || {}, k = photoOf(name);
  return a[name] || a[k] || a[`${k}-g`] || (l ? l.name : '');
};
const img = (l, name) => {
  const m = MANIFEST[name];
  if (!m) throw new Error(`${l ? l.slug : '?'}: image "${name}" is not in a manifest — run optimize-images.mjs, or re-upload it in the dashboard`);
  return { slug: name, dir: m.dir, base: m.base, widths: m.widths, w: m.w, h: m.h, avif: m.avif, alt: altOf(l, name) };
};
const srcset = (im) => im.widths.map((w) => `${imgPath(im, w)} ${w}w`).join(', ');
const src = (im, prefer = 1080) => imgPath(im, im.widths.find((w) => w >= prefer) || im.widths[im.widths.length - 1]);

// Every photo ships as AVIF (~40% lighter than the WebP) with the WebP as the fallback: wrap each
// optimized <img> in a <picture> with an AVIF <source>, and point image preloads at the AVIF set
// so the preload and the picture fetch the same file. Runs over generated and hand-written pages;
// idempotent — an <img> already inside a <picture>, or a typed preload, is left alone.
const avifSet = (set) => set.replace(/\.webp(?= \d+w)/g, '.avif');
const hasAvif = (set) => [...set.matchAll(/(?:brand_assets\/(?:optimized|uploads)|https?:\/\/[^ ,]*)\/([^ ,/]+)-\d+\.webp/g)].every(([, slug]) => MANIFEST[slug] && MANIFEST[slug].avif);
const inPicture = (html, at) => html.lastIndexOf('<picture', at) > html.lastIndexOf('</picture>', at);
const withAvif = (html) => html
  .replace(/<img\b[^>]*>/g, (m, at) => {
    const set = (m.match(/\bsrcset="([^"]+)"/) || [])[1];
    if (inPicture(html, at) || !set || !/(?:brand_assets\/(?:optimized|uploads)|https?:\/\/)[^"]+\.webp/.test(set) || !hasAvif(set)) return m;
    const sizes = (m.match(/\bsizes="([^"]+)"/) || [])[1];
    return `<picture><source type="image/avif"${sizes ? ` sizes="${sizes}"` : ''} srcset="${avifSet(set)}" />${m}</picture>`;
  })
  .replace(/<link rel="preload" as="image"(?! type=)([^>]*\bimagesrcset="([^"]+)"[^>]*)>/g, (m, rest, set) =>
    hasAvif(set) ? `<link rel="preload" as="image" type="image/avif"${rest.replace(set, avifSet(set))}>` : m);
const locLabel = (l) => LOCATIONS[l.location].label;
/* HIS WRITE-UP, AS THE SITE PRINTS IT. His adverts open with the website's own address, and the
   first line is what described a listing everywhere, so sixteen of them told Google, WhatsApp
   and the developments page nothing but "www.evolvepearlestates.co.ke" (2026-12-28). The page
   starts at the first line that is not just an address; the summary is the first that says
   something, or failing that the first there is. What he pasted is stored untouched. */
const isAddress = (s) => /^\s*(?:https?:\/\/|www\.)\S+\s*$/i.test(s);
export const linesOf = (l) => {
  const all = [l.intro, ...(l.about || [])];
  return all.slice(Math.max(0, all.findIndex((x) => !isAddress(x))));
};
/* THE MARKS IN WHAT HE PASTES (2027-01-02). His write-ups come out of a chat assistant with its
   marks still in: **bold**, "## " headings, "- " lists and | tables |. The page turns each into the
   real thing; the words are his and are never changed, and what he saved keeps its marks. `plain()`
   is the same line with no marks, for anywhere that is not the write-up itself. */
const unmark = (s) => s.replace(/\*\*/g, '').replace(/(^|[^\w*])\*(?=\S)|(?<=[^\s\d*])\*(?![\w*])/g, '$1');
const plain = (s) => unmark(String(s).replace(/^\s*#{1,6}\s+/, '').replace(/^\s*[-•●▪]\s+/, '')).trim();
const inline = (s) => String(s).split(/\*\*(?=\S)(.+?)(?<=\S)\*\*/).map((t, i) => (i % 2 ? `<strong>${esc(unmark(t))}</strong>` : esc(unmark(t)))).join('');
const cellsOf = (s) => s.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
export function writeUp(lines) {
  const kindOf = (s) => (/^\s*\|.*\|/.test(s) ? 'table' : /^\s*[-•●▪]\s+\S/.test(s) ? 'ul' : /^\s*([-*_]\s*){3,}$/.test(s) ? 'rule' : 'p');
  const out = [];
  for (let i = 0; i < lines.length;) {
    const kind = kindOf(lines[i]);
    let j = i + 1;
    if (kind === 'table' || kind === 'ul') while (j < lines.length && kindOf(lines[j]) === kind) j += 1;
    const run = lines.slice(i, j);
    i = j;
    if (kind === 'rule') continue;
    if (kind === 'ul') {
      out.push(`<ul class="wu-list">${run.map((s) => `<li>${inline(s.replace(/^\s*[-•●▪]\s+/, ''))}</li>`).join('')}</ul>`);
    } else if (kind === 'table') {
      const rows = run.map(cellsOf).filter((r) => !r.every((c) => /^:?-*:?$/.test(c)));
      if (!rows.length) continue;
      const wide = Math.max(...rows.map((r) => r.length));
      const full = rows.map((r) => [...r, ...Array(wide - r.length).fill('')]);
      // the first row names the columns, as it does in every table he has pasted
      const [head, ...body] = full.length > 1 ? full : [null, ...full];
      out.push(`<table class="wu-table">${head ? `<thead><tr>${head.map((c) => `<th scope="col">${inline(c)}</th>`).join('')}</tr></thead>` : ''}<tbody>${body.map((r) => `<tr>${r.map((c) => `<td>${inline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
    } else {
      const s = run[0].trim();
      const mark = /^#{1,6}\s+(.+)$/.exec(s) || /^\*\*([^*]{1,90})\*\*:?$/.exec(s);
      out.push(mark ? `<h3 class="wu-head">${esc(unmark(mark[1]))}</h3>` : `<p class="wel-lead">${inline(s)}</p>`);
    }
  }
  return out;
}
export const summaryOf = (l) => {
  const says = (x) => !isAddress(x) && (String(x).match(/[\p{L}\p{N}][\p{L}\p{N}’'.,-]*/gu) || []).length >= 6;
  const line = plain(linesOf(l).find((x) => says(x) && !/^\s*\|/.test(x)) || linesOf(l)[0]);
  return line.length <= 240 ? line : `${line.slice(0, 240).replace(/\s+\S*$/, '')}…`;
};
const first = (name) => name.split(' ')[0];
const initials = (name) => name.split(/\s+/).map((p) => p[0]).slice(0, 2).join('');
const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
/* Number words for headings. ONE list, because there were two — this one stopping at Six and
   another further down stopping at Ten — and the short one is what put "undefined home types"
   at the top of two live listing pages the day a development went past six layouts. Diamond Ivy
   has eight and the Syokimau block has seven; both read "undefined home types" in an <h2>.
   numWord NEVER returns undefined: past the end of the list it falls back to the numeral, which
   reads perfectly well in a heading. `zero` differs by sentence — "no listings are ready to
   occupy" wants a word, a heading that never renders at zero wants nothing. */
const NUM = ['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten', 'Eleven', 'Twelve'];
const numWord = (n, zero = '') => (n === 0 ? zero : NUM[n] || String(n));

const isDev = (l) => l.kind === 'development';
const purposeKey = (l) => (isDev(l) ? 'development' : l.purpose);
/* A property ticked "Show under Developments" answers to BOTH filters: it is still for sale (or
   to let) and it is now also among the developments. A card carries every purpose it answers
   to, space-separated, and site.js matches any one of them. */
const purposesOf = (l) => (isDev(l) ? ['development'] : l.inDevelopments ? [l.purpose, 'development'] : [l.purpose]);
const tone = (l) => (isDev(l) ? 'dev' : l.purpose === 'rent' ? 'rent' : 'sale');
/* Folds a listing's printed type ("Maisonette", "Studio apartments") into one of the five
   filter buckets in TYPE_FILTERS. TYPES in dashboard/core.mjs is the longer list the client
   picks from; every label there has to be caught by a word below or it filters as a flat.
   THE ORDER IS LOAD-BEARING: "warehouse" and "townhouse" both contain "house", so the
   commercial test has to run before the house test. Leave it first. */
const typeKey = (l) => {
  const t = l.type.toLowerCase();
  if (/office|commercial|retail|warehouse|shop/.test(t)) return 'office';
  if (/land|plot/.test(t)) return 'land';
  if (/penthouse/.test(t)) return 'penthouse';
  if (/house|villa|townhouse|maisonette|bungalow|mansion|cottage/.test(t)) return 'house';
  return 'apartment';
};
export const TYPE_FILTERS = [['apartment', 'Apartments'], ['house', 'Houses & villas'], ['penthouse', 'Penthouses'], ['office', 'Offices & commercial'], ['land', 'Land']];
/* Bedroom counts in a line of his own: "1, 2, 3, and 4 beds" is four of them, and "Luxury
   5-Bedroom Villa … KSh 115M" is one, not 115. Only numbers that lead up to the word count. */
const bedsIn = (s) => (String(s || '').match(/\d+(?:(?:[\s,&/–-]|and|or|to)+\d+)*[\s–-]*(?=bed|b[dr]\b)/gi) || [])
  .flatMap((run) => run.match(/\d+/g).map(Number));
/* The most bedrooms a listing offers, for the "3+" filter: its own figure, its unit table and
   its "Also available" line. The filter read the first of those alone, so a buyer asking for
   three bedrooms was not shown twelve listings that have them (2026-12-28).
   `|| []` matters: land and commercial listings can carry a bed count with no digits in it. */
export const maxBeds = (l) => Math.max(0, ...(String(l.beds || '').match(/\d+/g) || []).map(Number), ...bedSizesOf(l), ...bedsIn(l.alsoAvailable));
/* Cheapest and dearest price a listing actually offers, in millions of KES, for the budget
   filter. A development's headline price is its "from" figure, so a block whose units run
   7M to 40M would be invisible above 25M if we filtered on that alone — read the unit table
   where there is one, and fall back to the headline price where there is not. */
// BUDGETS are in millions, so every figure has to reach this in millions. A unit price string
// carries its own unit ("KES 250K a month"); the headline price carries it in price.unit. Until
// the dashboard could create listings everything on the site was in M and this never mattered —
// without it a 250K rental reads as 250M and lands in the top budget band.
const inMillions = (n, unit) => (/^k$/i.test(unit || '') ? n / 1000 : n);
const unitOf = (s) => (/\d\s*k\b/i.test(s) ? 'K' : 'M');
/* He types ranges into the price itself ("19.7M KSH - 28M KSH", "7.5M Ksh - 16,7M Ksh") and
   `price.num` holds one end only, so both are read off the label too. A comma is a decimal
   point unless exactly three digits follow it. */
const labelPrices = (s) => [...String(s || '').matchAll(/(\d[\d.,]*)\s*(m(?:illion)?|k)\b(?!²)/gi)]
  .map(([, n, u]) => inMillions(parseFloat(n.replace(/,(?=\d{3}(?!\d))/g, '').replace(',', '.')), u));
/* No home is sold for under KES 50,000: a figure that small is a slip, and one of them had the
   properties page saying homes start at KES 0.001213M. The dashboard refuses it now too. */
const LEAST_SALE = 0.05;
export const priceRange = (l) => {
  let nums = (l.units || [])
    .flatMap((u) => {
      const str = String(u.price || '');
      const said = labelPrices(str);   // both ends, where a unit type has a range
      if (said.length) return said;
      const n = parseFloat(str.replace(/[^\d.]/g, ''));
      return Number.isFinite(n) && n > 0 ? inMillions(n, unitOf(str)) : NaN;
    })
    .filter((n) => Number.isFinite(n) && n > 0);
  const head = parseFloat(l.price.num);
  if (Number.isFinite(head)) nums.push(inMillions(head, l.price.unit));
  nums.push(...labelPrices(l.price.label));
  if (l.purpose !== 'rent') nums = nums.filter((n) => n >= LEAST_SALE);
  return nums.length ? [Math.min(...nums), Math.max(...nums)] : [0, 0];
};
const ctaWord = (l) => (isDev(l) ? 'development' : l.category === 'land' ? 'plot' : l.category === 'commercial' ? 'space' : 'property');
const leadText = (l) => `${isDev(l) ? 'New development' : l.purpose === 'rent' ? 'To let' : 'For sale'} in ${locLabel(l)}`;
const priceCell = (l) => [l.price.num, l.price.unit, l.price.note, l.price.pre || BRAND.currency];

const ICON = {
  pin: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 21s-7-5.8-7-11a7 7 0 0 1 14 0c0 5.2-7 11-7 11Z"/><circle cx="12" cy="10" r="2.5"/></svg>',
  arrow: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6"/></svg>',
  chev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m6 9 6 6 6-6"/></svg>',
  arrowUp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7 17 17 7M9 7h8v8"/></svg>',
  chat: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 11.5a8 8 0 0 1-11.7 7.1L4 20l1.4-4.1A8 8 0 1 1 20 11.5Z"/><path d="M9.2 9.3c.2 1.9 1.6 3.6 3.6 4.3l1-1 1.8.8-.4 1.6c-3 .2-6.2-2.6-6.4-5.7l1.5-.5.9 1.7-1 .8"/></svg>',
  phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M5 4h3.5l1.7 4.3-2.2 1.5a11 11 0 0 0 6.2 6.2l1.5-2.2L20 15.5V19a1 1 0 0 1-1 1A16 16 0 0 1 4 5a1 1 0 0 1 1-1Z"/></svg>',
  mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="5.5" width="17" height="13" rx="1.5"/><path d="m4 7 8 6 8-6"/></svg>',
  check: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="m8.5 12.2 2.4 2.4 4.6-4.8"/></svg>',
  layers: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 3 2 8l10 5 10-5-10-5Z"/><path d="M2 14l10 5 10-5"/></svg>',
  tag: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20.6 13.4 12.4 21.6a2 2 0 0 1-2.8 0L3 15V4h11l6.6 6.6a2 2 0 0 1 0 2.8Z"/><circle cx="8" cy="8" r="1.3"/></svg>',
  calendar: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="4" y="5.5" width="16" height="14.5" rx="1.5"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/></svg>',
  home: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M3.5 11 12 4l8.5 7"/><path d="M5.5 9.5V20h13V9.5"/><path d="M10 20v-5.5h4V20"/></svg>',
  key: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="8" cy="15" r="4"/><path d="m11 12 8.5-8.5M16 7l2.5 2.5M14 9l2 2"/></svg>',
  crane: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M6 21V4h2v17M3 21h8M8 5h12l-3 3H8M17 8v5"/><rect x="15.5" y="13" width="3" height="3"/></svg>',
  area: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 9V4h5M15 4h5v5M20 15v5h-5M9 20H4v-5"/></svg>',
  hash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4 7 20M17 4l-2 16M4.5 9h16M3.5 15h16"/></svg>',
  info: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.4"/></svg>',
  grid: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="7" height="7" rx="1"/><rect x="13.5" y="3.5" width="7" height="7" rx="1"/><rect x="3.5" y="13.5" width="7" height="7" rx="1"/><rect x="13.5" y="13.5" width="7" height="7" rx="1"/></svg>',
  expand: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 4H4v5M15 4h5v5M15 20h5v-5M9 20H4v-5"/></svg>',
  prev: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M15 5 8 12l7 7"/></svg>',
  next: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="m9 5 7 7-7 7"/></svg>',
  instagram: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="5"/><circle cx="12" cy="12" r="4"/><circle cx="17.2" cy="6.8" r="0.9" fill="currentColor" stroke="none"/></svg>',
  tiktok: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M14 4v9.4a3.4 3.4 0 1 1-2.8-3.35"/><path d="M14 4a4.6 4.6 0 0 0 4.4 4.3"/></svg>',
  facebook: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><path d="M14 8.5h2.5V5H14a3.5 3.5 0 0 0-3.5 3.5V11H8v3.5h2.5V21H14v-6.5h2.5L17 11h-3V9a.5.5 0 0 1 .5-.5Z"/></svg>',
  linkedin: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round" aria-hidden="true"><rect x="3.5" y="3.5" width="17" height="17" rx="2.5"/><path d="M8 10.5V16M8 7.6v.3M11.5 16v-5.5M11.5 13c0-1.6 1-2.6 2.4-2.6s2.1 1 2.1 2.6V16"/></svg>',
};
const SOCIAL_LABEL = { instagram: 'Instagram', facebook: 'Facebook', linkedin: 'LinkedIn', tiktok: 'TikTok' };

/* ---------- brand lockup ---------- */
export function lockup(where = 'header') {
  if (BRAND.logo) {
    const [w, h] = BRAND.logoSize;
    return `<img src="${BRAND.logo}?v=${V}" width="${w}" height="${h}" alt="${esc(BRAND.name)}" class="brand-logo" />`;
  }
  return `<img src="${BRAND.mark}?v=${V}" width="40" height="40" alt="" class="brand-mark" />` +
    `<span class="brand-words"><span class="brand-name">${esc(BRAND.name)}</span><span class="brand-desc">${esc(BRAND.descriptor)}</span></span>`;
}

/* ---------- <head> for every page ----------
   Title and description, the canonical URL, Open Graph / Twitter cards with a share image, and
   schema.org structured data (JSON-LD). Absolute URLs come from BRAND.siteUrl. */
const SITE = BRAND.siteUrl.replace(/\/$/, '');
const abs = (path = '') => `${SITE}/${path === 'index.html' ? '' : path}`;
// share cards: the 1200×630 JPEG optimize-images.mjs writes for each cover; otherwise the largest webp
const shareImg = (name) => {
  const og = MANIFEST[`${name}-og`];
  if (og) return og.base ? `${String(og.base).replace(/\/$/, '')}/${og.file}` : abs(`brand_assets/${og.dir || 'optimized'}/${og.file}`);
  const m = MANIFEST[name];
  if (!m) return '';
  const p = imgPath({ slug: name, dir: m.dir, base: m.base }, m.widths[m.widths.length - 1]);
  return m.base ? p : abs(p);
};
const ldScript = (data) => `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;

export function headMeta(title, description, { path = '', image = '', type = 'website', ld = [] } = {}) {
  const img = image ? shareImg(image) : '';
  return `<title>${esc(title)}</title>
  <meta name="description" content="${esc(description)}" />
  <link rel="canonical" href="${abs(path)}" />
  <meta name="robots" content="${BRAND.noindex ? 'noindex, nofollow' : 'index, follow, max-image-preview:large'}" />
  <meta property="og:type" content="${type}" />
  <meta property="og:url" content="${abs(path)}" />
  <meta property="og:title" content="${esc(title)}" />
  <meta property="og:description" content="${esc(description)}" />
  <meta property="og:site_name" content="${esc(BRAND.name)}" />
  <meta property="og:locale" content="en_KE" />${img ? `
  <meta property="og:image" content="${img}" />${img.endsWith('-og.jpg') ? `
  <meta property="og:image:width" content="1200" />
  <meta property="og:image:height" content="630" />` : ''}
  <meta name="twitter:image" content="${img}" />` : ''}
  <meta name="twitter:card" content="${img ? 'summary_large_image' : 'summary'}" />
  <meta name="twitter:title" content="${esc(title)}" />
  <meta name="twitter:description" content="${esc(description)}" />
  <meta name="whatsapp" content="${BRAND.whatsapp}" />
  <meta name="budgets" content="${esc(BUDGETS.map((b) => `${b.value}|${b.label}`).join(','))}" />${BRAND.tagManager ? `
  <meta name="tag-manager" content="${BRAND.tagManager}" />` : ''}
  <link rel="icon" type="image/svg+xml" href="brand_assets/favicon.svg?v=${V}" />
  <link rel="icon" type="image/png" sizes="32x32" href="brand_assets/favicon-32.png?v=${V}" />
  <link rel="apple-touch-icon" href="brand_assets/favicon-180.png?v=${V}" />
  <meta name="theme-color" content="#1B352E" />
  ${[orgLd(), ...ld].map(ldScript).join('\n  ')}`;
}

/* ---------- structured data (schema.org) ---------- */
const ORG_ID = `${SITE}/#organization`;
function orgLd() {
  return {
    '@context': 'https://schema.org', '@type': 'RealEstateAgent', '@id': ORG_ID,
    name: BRAND.name, url: abs(), description: BRAND.summary,
    logo: abs('brand_assets/favicon-512.png'), image: shareImg('cove-aerial'),
    telephone: BRAND.phoneTel, email: BRAND.email,
    address: [{ '@type': 'PostalAddress', ...BRAND.postal, addressCountry: 'KE' }],
    areaServed: Object.values(LOCATIONS).map((a) => ({ '@type': 'Place', name: `${a.label}, ${a.city}` })),
    openingHours: BRAND.openingHours,
    sameAs: Object.values(BRAND.social).filter(Boolean),
  };
}
const crumbs = (items) => ({
  '@context': 'https://schema.org', '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: abs(path) })),
});
const money = (num, unit) => Math.round(parseFloat(String(num).replace(/,/g, '')) * ({ M: 1e6, K: 1e3 }[unit] || 1));
const unitPrice = (str) => { const m = String(str).match(/([\d.]+)\s*([MK])?/); return m ? money(m[1], m[2]) : null; };
const RESIDENCE = { apartment: 'Apartment', house: 'SingleFamilyResidence', penthouse: 'Apartment', office: 'Place', land: 'Place' };

function listingLd(l) {
  const loc = LOCATIONS[l.location];
  const address = { '@type': 'PostalAddress', streetAddress: l.address.split(',')[0], addressLocality: loc.label, addressRegion: loc.city, addressCountry: 'KE' };
  const big = (n) => {
    const m = MANIFEST[n];
    if (!m) return '';
    const p = imgPath({ slug: n, dir: m.dir, base: m.base }, m.widths[m.widths.length - 1]);
    return m.base ? p : abs(p);
  };
  const images = [shareImg(coverOf(l)), ...l.images.gallery.map(big)].filter(Boolean);
  let offers;
  if (isDev(l)) {
    const prices = l.units.map((u) => unitPrice(u.price)).filter(Boolean);
    offers = { '@type': 'AggregateOffer', priceCurrency: BRAND.currency, lowPrice: Math.min(...prices), highPrice: Math.max(...prices),
      ...(unitSum(l.units, 'available') != null ? { offerCount: unitSum(l.units, 'available') } : {}), availability: 'https://schema.org/PreOrder', seller: { '@id': ORG_ID } };
  } else {
    const price = money(l.price.num, l.price.unit);
    offers = { '@type': 'Offer', price, priceCurrency: BRAND.currency, availability: 'https://schema.org/InStock',
      businessFunction: l.purpose === 'rent' ? 'http://purl.org/goodrelations/v1#LeaseOut' : 'http://purl.org/goodrelations/v1#Sell',
      seller: { '@id': ORG_ID },
      ...(l.purpose === 'rent' ? { priceSpecification: { '@type': 'UnitPriceSpecification', price, priceCurrency: BRAND.currency, unitCode: 'MON', ...(l.category === 'commercial' ? { referenceQuantity: { '@type': 'QuantitativeValue', value: 1, unitCode: 'FTK' } } : {}) } } : {}) };
  }
  const single = !isDev(l) && /^[\d,.]+$/.test(String(l.area || ''));
  /* A development of houses is not an ApartmentComplex, and a count of "units available" is
     an apartment block's idea. This tested the literal string 'Villas', which now misses every
     other house type the dashboard can write — ask the bucket instead. */
  const about = isDev(l)
    ? { '@type': typeKey(l) === 'house' ? 'Residence' : 'ApartmentComplex', name: l.name, address,
        ...(typeKey(l) !== 'house' && unitSum(l.units, 'total') != null ? { numberOfAccommodationUnits: unitSum(l.units, 'total'), numberOfAvailableAccommodationUnits: unitSum(l.units, 'available') } : {}),
        amenityFeature: (l.amenities || []).map((a) => ({ '@type': 'LocationFeatureSpecification', name: a, value: true })) }
    : { '@type': RESIDENCE[typeKey(l)], name: l.name, address,
        ...(given(l.beds) ? { numberOfRooms: Math.max(...bedsOf(l)), numberOfBedrooms: Math.max(...bedsOf(l)) } : {}),
        ...(given(l.baths) ? { numberOfBathroomsTotal: parseInt(l.baths, 10) } : {}),
        ...(single ? { floorSize: { '@type': 'QuantitativeValue', value: parseFloat(String(l.area).replace(/,/g, '')), unitCode: { 'm²': 'MTK', acres: 'ACR' }[l.areaUnit] || 'FTK' } } : {}),
        amenityFeature: (l.features || []).map((a) => ({ '@type': 'LocationFeatureSpecification', name: a, value: true })) };
  return [
    { '@context': 'https://schema.org', '@type': 'RealEstateListing', name: l.name, description: summaryOf(l), url: abs(`listing-${l.slug}.html`),
      image: images, offers, about, provider: { '@id': ORG_ID }, identifier: l.ref },
    crumbs(listingTrail(l)),
  ];
}
const itemList = (items) => ({
  '@context': 'https://schema.org', '@type': 'ItemList',
  itemListElement: items.map((l, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(`listing-${l.slug}.html`), name: l.name })),
});
const PAGE_LD = {
  'index.html': () => [{ '@context': 'https://schema.org', '@type': 'WebSite', name: BRAND.name, url: abs(), publisher: { '@id': ORG_ID } }],
  'properties.html': () => [itemList([...PROPERTIES, ...DEVELOPMENTS]), crumbs([['Home', 'index.html'], ['Properties', 'properties.html']])],
  'developments.html': () => [itemList(SHOWCASE), crumbs([['Home', 'index.html'], ['Developments', 'developments.html']])],
  'contact.html': () => [crumbs([['Home', 'index.html'], ['Contact', 'contact.html']])],
};

/* ---------- "not given" is not a figure ----------
   The dashboard stored "0" for a bedroom count the client left blank and "—" for a blank area.
   Both are truthy, so every guard written to drop them — `l.beds ? …` — let them straight
   through. PineCrest went live with a card reading "0 BR bedrooms · 0 bathrooms", a Bedrooms
   row in its table saying 0, JSON-LD telling Google the flat has no bedrooms and no bathrooms,
   and the buyer's guide advertising "0 beds in Kilimani at KES 160K a month".
   core.mjs now stores a blank figure blank; these two catch what is already written, and keep
   catching a client who types 0 into a box they mean to leave empty.
   A FIGURE IS GIVEN WHEN IT HAS A DIGIT AND IS NOT ZERO. No home on this site has none — a
   studio is the only one that could, and a studio should read "Studio" rather than "0"
   anyway, so handle that when they first list one. */
const given = (v) => { const t = String(v ?? '').trim(); return /\d/.test(t) && t !== '0'; };
/* Only a literal zero is rewritten. A spec cell may legitimately hold no number at all — the
   commercial strip has one whose note is the property type — so an empty cell is left alone. */
/* "a flat", "an apartment" — the guide band names a home by its type when no bed count was
   ever typed in, and a bare type reads as a dropped word. */
const article = (w) => `${/^[aeiou]/.test(w) ? 'an' : 'a'} ${esc(w)}`;
const onRequest = (cell) => String(cell[0]).trim() !== '0' ? cell
  : ['—', '', /on request$/.test(cell[2]) ? cell[2] : `${cell[2]} on request`];

/* ---------- the spec strip (the site's signature) ----------
   cells: [number, unit, note, prefix?] — a flyer-style panel of three figures. */
export function spec(cells, { variant = 'dark', compact = false, lead = '' } = {}) {
  return `<div class="spec spec--${variant}${compact ? ' spec--compact' : ''}">` +
    (lead ? `<p class="spec-lead">${esc(lead)}</p>` : '') +
    `<div class="spec-cells">` +
    cells.map(([num, unit, note, pre]) =>
      `<div class="spec-cell${String(num).length > 5 ? ' spec-cell--long' : ''}"><span class="spec-num">${pre ? `<span class="pre">${esc(pre)}</span>` : ''}${esc(num)}${unit ? `<small>${esc(unit)}</small>` : ''}</span><span class="spec-note">${esc(note)}</span></div>`).join('') +
    `</div></div>`;
}
/* sum a unit field, but only when every unit states it — a development may not publish counts */
const unitSum = (units, k) => units.length && units.every((u) => typeof u[k] === 'number') ? units.reduce((n, u) => n + u[k], 0) : null;
/* Two figures and the price. The price has a cell of its own, so a fact that is a price is passed
   over: three developments read "4M from KES" beside "KES 4M from" and never said how big the
   homes are, though they publish it (2026-12-29). */
export const bandCells = (l) => {
  const facts = l.facts.filter(([, unit]) => unit !== 'M' && unit !== 'K');
  return [...(l.spec || [facts[0], facts[facts.length - 1]]).map(onRequest), priceCell(l)];
};

/* ---------- header ---------- */
const NAV = [
  ['index.html', 'Home', 'home'],
  ['properties.html', 'Properties', 'properties'],
  ['developments.html', 'Developments', 'developments'],
  ['index.html#services', 'Services', 'services'],
  ['contact.html', 'Contact', 'contact'],
];
const VIEWING = 'contact.html?intent=viewing#enquire';

/* ---------- the mobile menu's expandable branches ----------
   Every entry is DERIVED from LISTINGS, so the menu can never offer a branch with nothing
   behind it — the same rule the footer's area list follows. They have no rentals today, so
   there is no "To let" branch; add one in the dashboard and it appears on the next build. */
const nCount = (fn) => LISTINGS.filter(fn).length;
const mItem = (href, label, n) =>
  `<li><a href="${href}" class="mnav-item"><span>${esc(label)}</span>${n != null ? `<span class="mnav-n">${n}</span>` : ''}</a></li>`;

/* =====================================================================================
   WHAT A BUYER TYPES (2026-12-20)
   The client sent a list of searches he wants the site found for — "3 bedroom apartments for
   sale in Nairobi", "apartments for sale in Kileleshwa" — and the aim, in his words, is "to
   have multiple pages ranking for different searches rather than relying on homepage alone".
   Two halves, both built ONLY from the listings' own fields:

   1. Every listing page now leads with the phrase a buyer would type, in its <title> and H1,
      instead of its name. "PineCrest" and "Gemini" are names nobody searches for; "3 bedroom
      apartment for sale in Syokimau" is. The phrase is assembled from bedrooms, type, purpose,
      area and furnishing — a field nobody filled in is LEFT OUT, never guessed. PineCrest has
      no bedroom count in its data, so it reads "Apartment for rent in Kilimani" until one is
      given. The name still shows above the heading wherever it is a real name.

   2. One SEARCH PAGE per phrase (searchPage() below), written beside the listing pages.
   ===================================================================================== */
const bedsOf = (l) => {
  if (isDev(l)) return l.units.map((u) => u.beds).filter((n) => Number.isInteger(n) && n >= 0);
  if (!given(l.beds)) return [];
  const n = String(l.beds).match(/\d+/g).map(Number);
  // "1–4" is a range, not two counts: spell out every bedroom count in it
  return n.length > 1 ? Array.from({ length: n[n.length - 1] - n[0] + 1 }, (_, i) => n[0] + i) : n;
};
const bedPhrase = (list) => {
  const s = [...new Set(list)].sort((a, b) => a - b);
  if (!s.length) return '';
  if (s.length === 1) return s[0] === 0 ? 'studio' : `${s[0]} bedroom`;
  const lo = s[0] === 0 ? 'studio' : String(s[0]);
  return `${lo} ${s.length === 2 ? 'and' : 'to'} ${s[s.length - 1]} bedroom`;
};
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const SMALL_WORDS = new Set(['for', 'in', 'and', 'to', 'a', 'an', 'of', 'the']);
const titleCase = (s) => s.split(' ').map((w, i) => (i && SMALL_WORDS.has(w) ? w : cap(w))).join(' ');
const isFurnished = (l) => /^(fully\s+)?furnished/i.test(String(l.furnished || ''));

/* Ready to move into, or off plan (client's ask, 2026-12-24: a dropdown under "Apartments for
   sale" and "Houses for sale"). The dashboard's "Ready or off plan" box sets `stage`; until he
   sets it, his own status line says it ("Offplan", "0ff-plan", "Ready to occupy", "New &
   ready"), and a hand-authored listing's completion date does ("Completing December 2026").
   Off plan is tested first: "ready by 2027" is a building that is not ready. A listing whose
   words say neither ("For sale") is in NEITHER row — it still shows under the parent link. */
const STAGE_RE = { offplan: /\b[o0]ff[\s-]?plan\b|\bcompleting\b|under construction|ready by\b/i, ready: /\bready\b|\boccupy\b|\bcompleted\b|move[\s-]?in/i };
export function stageOf(l) {
  if (l.stage === 'ready' || l.stage === 'offplan') return l.stage;
  if (l.purpose !== 'sale') return null;
  const t = [l.status, l.year, l.completion].filter(Boolean).join(' ');
  return STAGE_RE.offplan.test(t) ? 'offplan' : STAGE_RE.ready.test(t) ? 'ready' : null;
}
/* Furnished or not, for a let (client's ask, same day). The dashboard's "Furnishing" box writes
   `furnished` ("Furnished" / "Unfurnished", the field the hand-authored listings already
   carry); until then his own write-up says it, but only when it names ONE of the two —
   "furnished or unfurnished options" and "semi-furnished" decide nothing. */
export function furnishOf(l) {
  const f = String(l.furnished || '');
  if (/\bunfurnished\b/i.test(f)) return 'unfurnished';
  if (/\bfurnished\b/i.test(f)) return 'furnished';
  if (l.purpose !== 'rent') return null;
  const t = [l.title, l.intro, ...(l.about || [])].filter(Boolean).join(' ');
  if (/semi[\s-]?furnished/i.test(t)) return null;
  const un = /\bunfurnished\b/i.test(t), yes = /\bfurnished\b/i.test(t);
  return un && !yes ? 'unfurnished' : yes && !un ? 'furnished' : null;
}
export function searchPhrase(l) {
  const beds = bedPhrase(bedsOf(l));
  // "2 and 3 bedroom apartment" is one flat with two bedroom counts; more than one count means
  // more than one home, so the noun goes plural ("1 and 2 bedroom apartments", "Studio to 4
  // bedroom apartments").
  const many = /\b(and|to)\b/.test(beds);
  const noun = ((t) => (many && !/s$/.test(t) ? `${t}s` : t))(l.type.toLowerCase());
  const what = beds === 'studio' && /studio/.test(noun) ? noun : [beds, noun].filter(Boolean).join(' ');
  return cap(`${isFurnished(l) ? 'furnished ' : ''}${what} ${l.purpose === 'rent' ? 'for rent' : 'for sale'} in ${locLabel(l)}`);
}
// "Kileleshwa — 3 Bed + SQ, ready to occupy" is a description, not a name; "Gemini" is a name.
const isNamed = (l) => !new RegExp(`^(${locLabel(l)}|new apartments)\\b`, 'i').test(l.name);
// the H1 sets the place in the heavy weight, the house style for every heading on the site.
// A headline the client wrote may name the place anywhere ("Syokimau studio, 1 to 4 beds for
// sale"), so where it does not end "in <place>", the place itself is set heavy wherever it is.
const phraseHeading = (phrase, place) => {
  const tail = ` in ${place}`;
  if (phrase.endsWith(tail)) return `${esc(phrase.slice(0, -tail.length))} <strong>in ${esc(place)}</strong>`;
  const at = phrase.toLowerCase().indexOf(place.toLowerCase());
  return at < 0 ? esc(phrase)
    : `${esc(phrase.slice(0, at))}<strong>${esc(phrase.slice(at, at + place.length))}</strong>${esc(phrase.slice(at + place.length))}`;
};
/* The listing page's headline: the client's own when he wrote one in the dashboard (`title`,
   2026-12-22), otherwise the phrase built from the listing's own fields. */
const ownTitle = (l) => String(l.title || '').trim();
const headingOf = (l) => ownTitle(l) || searchPhrase(l);

/* ---------- the photographs first ----------
   The client pointed at a Ravi Homes listing on 2026-12-20: "Images then property details
   below it." The page used to open on one photograph behind the name, with the rest of them
   two screens down beside the key facts. Now: the heading, then every photograph.
   Desktop shows one lead photograph and four beside it; a phone gets a strip you swipe, with a
   counter. EVERY photograph is in the markup (lazy, and hidden past the fifth on a desktop, so
   those are never fetched there), which is what the lightbox opens — one source of truth.
   A photograph and its crops count once: the cover and its gallery crop are the same picture. */
const MOSAIC_SHOWN = 5;
/* How wide the lead photograph is on the page, which is how the browser picks a file. The preload
   in <head> must say the same thing, or the photograph is fetched twice. */
const LEAD_SIZES = '(min-width:1280px) 788px, (min-width:1024px) 56vw, 100vw';
function mosaic(l) {
  const seen = new Set();
  const names = [coverOf(l), ...(l.images.gallery || [])].filter((n) => {
    const k = photoOf(n);
    if (seen.has(k) || !MANIFEST[n]) return false;
    seen.add(k);
    return true;
  });
  const n = names.length;
  const tiles = names.map((name, i) => {
    const im = img(l, name);
    const lead = i === 0;
    const more = i === MOSAIC_SHOWN - 1 && n > MOSAIC_SHOWN
      ? `<span class="lmosaic-more" aria-hidden="true">+${n - MOSAIC_SHOWN}</span>` : '';
    return `<button type="button" class="lmosaic-tile${lead ? ' is-lead' : ''}" data-mosaic-open="${i}" data-full="${imgPath(im, im.widths[im.widths.length - 1])}" aria-label="Open photograph ${i + 1} of ${n}">
          <img src="${src(im, lead ? 1080 : 640)}" srcset="${srcset(im)}" sizes="${lead ? LEAD_SIZES : '(min-width:1024px) 22vw, 100vw'}" width="${im.w}" height="${im.h}" alt="${esc(im.alt)}"${lead ? ' fetchpriority="high"' : ' loading="lazy"'} decoding="async" />${more}
        </button>`;
  }).join('\n        ');
  return {
    lead: img(l, names[0]),
    html: `<div class="lmosaic-wrap" data-mosaic${l.imagery ? ` data-imagery="${esc(l.imagery)}"` : ''}>
        <div class="lmosaic" data-mosaic-strip data-n="${Math.min(n, MOSAIC_SHOWN)}">
        ${tiles}
        </div>
        ${l.imagery ? `<span class="lmosaic-caption" aria-hidden="true">${esc(l.imagery)}</span>` : ''}
        ${n > 1 ? `<span class="lmosaic-count" aria-hidden="true" data-mosaic-count>1 / ${n}</span>
        <button type="button" class="lmosaic-all" data-mosaic-open="0">${ICON.grid}View all ${n} photographs</button>` : ''}
      </div>`,
  };
}

/* ---------- search pages ----------
   One page per search a buyer actually types. Built from LISTINGS like the menus are:

   • A page exists only while at least MIN_LISTINGS listings answer it. Below that it is not
     written, is left out of the sitemap, the footer and every link, and an old copy is
     deleted. So the day the agency adds a second Kilimani sale, or its first plot of land, in
     the dashboard, that page appears on the next Publish — and when the last one sells, it
     goes. An empty "land for sale" page is a doorway page to Google and a false claim of stock
     to a buyer; this site makes neither. On 2026-12-20 that holds back three of the eleven
     phrases the client sent: Kilimani (its one listing, PineCrest, is a let), commercial and
     land (none listed). One listing is not enough either — that is the listing page's own job,
     and its H1 now carries the phrase (Embassy Residence answers "apartments for sale in
     Parklands" by itself).
   • "Houses for rent" IS written, because in Nairobi a "house to let" is any home — but its
     heading says "Houses and apartments" and its first paragraph says plainly that every home
     on it is an apartment while that is true.
   • Every figure — counts, prices, bedrooms, areas, completion dates, payment terms — and
     every FAQ answer is computed from the data. There is no prose about a neighbourhood or the
     market that the firm has not published; an area page quotes the LOCATIONS blurb the site
     already uses.
   • The bedroom pages read the developments' UNIT TABLES, not their headline prices, so a
     development is on the 1-bedroom page only if it really has a 1-bedroom layout, and the
     comparison table names that layout, its floor area and its price. */
/* A listing's <title>: the phrase first, because that is what is matched and what shows in
   bold in the results, then whatever tells it apart from its neighbours — the name where it
   has one, the price where it does not. Checked for uniqueness when the pages are written. */
const listingTitle = (l) => {
  // "LuckInn Ivy — 3 Bed + DSQ, 170 m²" is a name plus a description: keep the name, add the price
  const [name, rest] = l.name.split(' — ');
  const tail = !isNamed(l) ? l.price.label : rest ? `${name}, ${l.price.label}` : name;
  // his own headline goes in as he wrote it; the generated phrase is title-cased
  return `${ownTitle(l) || titleCase(searchPhrase(l))} — ${tail} | ${BRAND.name}`;
};
{
  const seen = new Map();
  for (const l of LISTINGS) {
    const t = listingTitle(l);
    if (seen.has(t)) console.warn(`  ! ${l.slug} and ${seen.get(t)} share the title "${t}"`);
    seen.set(t, l.slug);
  }
}
const MIN_LISTINGS = 2;
const APARTMENTS = new Set(['apartment', 'penthouse']);
const forSale = (l) => l.purpose !== 'rent';
const kes = (n) => (n >= 1e6 ? `KES ${+(n / 1e6).toFixed(2)}M` : `KES ${Math.round(n / 1e3)}K`);

/* One row per home a buyer could choose: each layout of a development, and each property.
   A property that is also one of a development's layouts — the two LuckInn Ivy units are both
   — would otherwise be listed twice, so the layout gives way to the property, which has a page
   of its own. "The same home" is read off the data: same area, bedrooms and price. */
function homesOf(l, { dedupe = true } = {}) {
  if (!isDev(l)) {
    const b = bedsOf(l);
    return [{ l, name: l.type, beds: b.length ? Math.max(...b) : null,
      size: given(l.area) ? `${l.area} ${l.areaUnit || ''}`.trim() : '',
      price: money(l.price.num, l.price.unit), label: l.price.label }];
  }
  return l.units.map((u) => ({ l, name: u.name, beds: Number.isInteger(u.beds) ? u.beds : null,
    size: /\d/.test(u.size || '') ? u.size : '', price: unitPrice(u.price), label: u.price }))
    .filter((h) => !dedupe || !LISTINGS.some((p) => !isDev(p) && p.purpose === 'sale' && p.location === l.location
      && bedsOf(p).length && Math.max(...bedsOf(p)) === h.beds && money(p.price.num, p.price.unit) === h.price));
}
const layoutOf = (h) => (isDev(h.l) ? h.name : h.beds ? plural(h.beds, 'bedroom') : h.l.type);

const SALE_CRUMB = ['For sale', 'properties.html?purpose=sale'];
const SEARCH_DEFS = [
  ...[1, 2, 3, 4, 5, 6].map((n) => ({
    file: `${n}-bedroom-apartments-for-sale-in-nairobi.html`, group: 'beds', beds: n,
    phrase: `${n} bedroom apartments for sale in Nairobi`, place: 'Nairobi', crumb: SALE_CRUMB,
    fits: (l) => forSale(l) && APARTMENTS.has(typeKey(l)), home: (h) => h.beds === n,
  })),
  ...Object.entries(LOCATIONS).map(([key, a]) => ({
    file: `apartments-for-sale-in-${key}.html`, group: 'area', location: key,
    phrase: `Apartments for sale in ${a.label}`, place: a.label, blurb: a.blurb, crumb: SALE_CRUMB,
    fits: (l) => forSale(l) && APARTMENTS.has(typeKey(l)) && l.location === key, home: () => true,
  })),
  { file: 'houses-for-rent-in-nairobi.html', group: 'rent', rent: true,
    phrase: 'Houses for rent in Nairobi', heading: 'Houses and apartments to rent', place: 'Nairobi',
    crumb: ['To let', 'properties.html?purpose=rent'],
    fits: (l) => l.purpose === 'rent' && (APARTMENTS.has(typeKey(l)) || typeKey(l) === 'house'), home: () => true },
  { file: 'commercial-property-for-sale-in-nairobi.html', group: 'type',
    phrase: 'Commercial property for sale in Nairobi', place: 'Nairobi', crumb: SALE_CRUMB,
    fits: (l) => forSale(l) && typeKey(l) === 'office', home: () => true },
  { file: 'land-for-sale-in-nairobi.html', group: 'type',
    phrase: 'Land for sale in Nairobi', place: 'Nairobi', crumb: SALE_CRUMB,
    fits: (l) => forSale(l) && typeKey(l) === 'land', home: () => true },
];
export const SEARCHES = SEARCH_DEFS.map((d) => {
  const items = LISTINGS.filter(d.fits).filter((l) => homesOf(l, { dedupe: false }).some(d.home))
    .sort((a, b) => priceRange(a)[0] - priceRange(b)[0] || a.name.localeCompare(b.name));
  const homes = items.flatMap(homesOf).filter(d.home).filter((h) => h.price)
    .sort((a, b) => a.price - b.price || a.l.name.localeCompare(b.l.name));
  return { ...d, items, homes, live: items.length >= MIN_LISTINGS && homes.length > 0 };
});
export const LIVE_SEARCHES = SEARCHES.filter((s) => s.live);
/* NEVER a listing page (2026-12-26). This pattern also matched listing files the client names
   "… for sale in Lavington", so a listing whose area had no search page yet was written and then
   deleted again by the clean-up below: "5 bedrooms plus 2 dsqs for sale in Lavington" and the
   Runda Paradise mansion 404'd on the live site straight after he published them. */
const SEARCH_FILE_RE = /^(?!listing-|agent-)[a-z0-9-]+-for-(?:sale|rent)-in-[a-z-]+\.html$/;
const areaSearch = (key) => LIVE_SEARCHES.find((s) => s.group === 'area' && s.location === key);
const rentSearch = () => LIVE_SEARCHES.find((s) => s.group === 'rent');
// the search pages a listing answers, for the links under it
const searchesOf = (l) => LIVE_SEARCHES.filter((s) => s.items.includes(l));

/* The trail from the homepage to a listing, used by the breadcrumb on the page AND by its
   BreadcrumbList structured data, so the two cannot disagree. Each step goes to the most
   specific live page there is: the area's search page when it is written, the filtered
   properties page when it is not. */
function listingTrail(l) {
  const dev = isDev(l);
  const purpose = dev ? ['Developments', 'developments.html']
    : l.purpose === 'rent' ? (rentSearch() ? ['To let', rentSearch().file] : ['To let', 'properties.html?purpose=rent'])
    : SALE_CRUMB;
  const area = forSale(l) && APARTMENTS.has(typeKey(l)) && areaSearch(l.location);
  return [['Home', 'index.html'], purpose,
    [locLabel(l), area ? area.file : `properties.html?location=${l.location}`],
    [l.name, `listing-${l.slug}.html`]];
}
const crumbNav = (trail) => `<nav class="lhero-crumb" aria-label="Breadcrumb"><ol>${trail.map(([t, h], i) => i === trail.length - 1
  ? `<li><span aria-current="page">${esc(t)}</span></li>`
  : `<li><a href="${h}">${esc(t)}</a></li>`).join('')}</ol></nav>`;

const faqHtml = (items) => items.map(([q, ans], i) => `<div class="faq-item${i === 0 ? ' is-open' : ''}" data-reveal style="--reveal-delay:${i * 45}ms">
            <button type="button" class="faq-q" data-faq-toggle aria-expanded="${i === 0}" aria-controls="faq-a-${i}" id="faq-q-${i}">
              <span>${q}</span>
              <span class="faq-icon" aria-hidden="true"></span>
            </button>
            <div class="faq-a" id="faq-a-${i}" role="region" aria-labelledby="faq-q-${i}" aria-hidden="${i !== 0}">
              <div class="faq-a-inner"><p>${ans}</p></div>
            </div>
          </div>`).join('\n          ');

const listLink = (l) => `<a href="listing-${l.slug}.html">${esc(l.name)}</a>`;
const andList = (xs) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`);
const word = (n) => numWord(n, 'no').toLowerCase();
const completionOf = (l) => l.completion || (l.construction && l.construction.completion)
  || (/^completing\s+(.+)$/i.exec(l.status || '') || [])[1] || '';
const isReady = (l) => /ready/i.test(l.status || '');
const perMonth = (s) => (s.rent ? ' a month' : '');
const priceSpan = (s) => {
  const lo = s.homes[0].price, hi = s.homes[s.homes.length - 1].price;
  return lo === hi ? `${kes(lo)}${perMonth(s)}` : `${kes(lo)} to ${kes(hi)}${perMonth(s)}`;
};
// "two 1-bedroom layouts, three 2-bedroom layouts" — the size mix, counted off the homes
const bedMix = (homes) => {
  const by = new Map();
  for (const h of homes) if (h.beds != null) by.set(h.beds, (by.get(h.beds) || 0) + 1);
  return [...by.entries()].sort((a, b) => a[0] - b[0])
    .map(([b, c]) => `${word(c)} ${b === 0 ? 'studio' : `${b}-bedroom`}`);
};

function searchCopy(s) {
  const devs = s.items.filter(isDev), props = s.items.filter((l) => !isDev(l));
  const areas = [...new Set(s.items.map(locLabel))];
  const kinds = [devs.length && plural(devs.length, 'development').replace(/^\d+/, word(devs.length)),
    props.length && `${word(props.length)} individual ${s.rent || s.group !== 'type' ? (props.length === 1 ? 'apartment' : 'apartments') : (props.length === 1 ? 'listing' : 'listings')}`].filter(Boolean);
  const lo = s.homes[0], hi = s.homes[s.homes.length - 1];
  const at = (h) => `${listLink(h.l)}${s.group !== 'area' && !h.l.name.includes(locLabel(h.l)) ? ` in ${esc(locLabel(h.l))}` : ''} (${esc(layoutOf(h))})`;
  const paras = [];
  if (s.group === 'beds') {
    paras.push(`${cap(word(s.items.length))} places to buy a ${s.beds} bedroom apartment in Nairobi right now: ${andList(kinds)}, in ${andList(areas.map(esc))}.`);
    paras.push(lo === hi ? `The price is ${kes(lo.price)}.` : `The least expensive is ${at(lo)}, at ${kes(lo.price)}; the most, ${at(hi)}, at ${kes(hi.price)}. Every one is in the table below with its floor area.`);
  } else if (s.group === 'area') {
    paras.push(`${cap(plural(s.items.length, 'listing').replace(/^\d+/, word(s.items.length)))} for sale in ${esc(s.place)} right now: ${andList(kinds)}, with ${word(s.homes.length)} ${s.homes.length === 1 ? 'layout' : 'layouts'} between them: ${andList(bedMix(s.homes))}.`);
    paras.push(`Prices run from ${priceSpan(s)}. ${esc(s.blurb)}`);
  } else if (s.group === 'rent') {
    const houses = s.items.filter((l) => typeKey(l) === 'house').length;
    paras.push(`${cap(word(s.items.length))} ${s.items.length === 1 ? 'home' : 'homes'} to rent right now, in ${andList(areas.map(esc))}, from ${priceSpan(s)}.`);
    if (!houses) paras.push(s.items.length === 2 ? 'Both are apartments. A house to let will be listed here as soon as we have one.' : 'Every one is an apartment. A house to let will be listed here as soon as we have one.');
  } else {
    paras.push(`${cap(plural(s.items.length, 'listing').replace(/^\d+/, word(s.items.length)))} in ${andList(areas.map(esc))}, from ${priceSpan(s)}.`);
  }
  return paras;
}

function searchFaq(s) {
  const lo = s.homes[0], hi = s.homes[s.homes.length - 1];
  const what = s.group === 'beds' ? `a ${s.beds} bedroom apartment in Nairobi`
    : s.group === 'area' ? `an apartment in ${s.place}` : s.rent ? 'a home to rent' : s.phrase.toLowerCase().replace(/ for sale.*/, '');
  const at = (h) => `${listLink(h.l)} (${esc(layoutOf(h))})`;
  const q = [];
  q.push([`How much does ${esc(what)} cost?`, lo === hi
    ? `On our books today, ${kes(lo.price)}${perMonth(s)}: ${at(lo)}.`
    : `On our books today, from ${kes(lo.price)}${perMonth(s)} at ${at(lo)} to ${kes(hi.price)}${perMonth(s)} at ${at(hi)}. The table above lists every one in between.`]);
  if (s.group === 'beds') {
    const by = s.items.reduce((m, l) => m.set(l.location, (m.get(l.location) || 0) + 1), new Map());
    q.push([`Which areas have ${s.beds} bedroom apartments for sale?`, `${andList([...by.entries()].map(([k, c]) => {
      const a = areaSearch(k);
      const label = esc(LOCATIONS[k].label);
      return `${a ? `<a href="${a.file}">${label}</a>` : label} (${plural(c, 'listing')})`;
    }))}.`]);
  }
  if (s.group === 'area') q.push([`What sizes are there?`, `${cap(andList(bedMix(s.homes)))} ${s.homes.length === 1 ? 'layout' : 'layouts'}. Floor areas and prices for each are in the table above.`]);
  if (!s.rent) {
    const ready = s.items.filter(isReady);
    const later = s.items.filter((l) => !isReady(l) && completionOf(l));
    const parts = [
      ready.length === s.items.length ? 'Yes. Every listing here is ready to occupy today.'
        : ready.length ? `Yes: ${word(ready.length)} of the ${word(s.items.length)} listings here ${ready.length === 1 ? 'is' : 'are'} ready to occupy today, ${ready.length === 1 ? 'marked' : 'each marked'} &ldquo;Ready to occupy&rdquo; in the list above.`
        : 'Not yet. Nothing here is ready to occupy today.',
      later.length ? `${andList(later.map((l) => `${listLink(l)} completes in ${esc(completionOf(l))}`))}.` : '',
    ].filter(Boolean);
    q.push(['Can I move in straight away?', parts.join(' ')]);
    const plans = s.items.filter((l) => l.payment);
    if (plans.length) q.push(['Is there a payment plan?', `${plans.map((l) => `${listLink(l)}: ${esc(l.payment.map(([p, what, w]) => `${p} ${what.toLowerCase()} ${w}`).join(', '))}.`).join(' ')} For anything else, the terms are the seller&rsquo;s; ask us for them on the listing you want.`]);
  }
  q.push(['How do I arrange a viewing?', `Message us on WhatsApp or call ${BRAND.phone}, and tell us which listing you want to see. The form at the foot of this page opens WhatsApp with your details already written out.`]);
  return q;
}

function searchTable(s) {
  const priceHead = s.rent ? 'Rent' : 'Price';
  return `<div class="ctable-wrap" data-reveal>
        <table class="ctable">
          <caption class="sr-only">${esc(cap(s.phrase))}: every layout, least expensive first</caption>
          <thead><tr><th scope="col">Listing</th><th scope="col">Layout</th><th scope="col">Floor area</th><th scope="col">Status</th><th scope="col" class="is-num">${priceHead}</th></tr></thead>
          <tbody>
            ${s.homes.map((h) => `<tr>
              <th scope="row" data-label="Listing"><a href="listing-${h.l.slug}.html">${esc(h.l.name)}</a>${s.group === 'area' ? '' : `<span>${esc(locLabel(h.l))}</span>`}</th>
              <td data-label="Layout">${esc(layoutOf(h))}</td>
              <td data-label="Floor area">${h.size ? esc(h.size) : '<span class="ctable-na">On request</span>'}</td>
              <td data-label="Status">${esc(h.l.status)}</td>
              <td data-label="${priceHead}" class="is-num">${esc(h.label)}</td>
            </tr>`).join('\n            ')}
          </tbody>
        </table>
      </div>`;
}

/* The links between search pages: every other live one, with its count. These and the
   footer's list are how a crawler — and a buyer who landed on the wrong one — finds the rest. */
const searchChips = (except = '') => LIVE_SEARCHES.filter((s) => s.file !== except).map((s) =>
  `<li><a href="${s.file}" class="search-chip"><span>${esc(cap(s.phrase))}</span><span class="search-chip-n" aria-label="${plural(s.items.length, 'listing')}">${s.items.length}</span></a></li>`).join('\n          ');

export function searchesBand() {
  if (!LIVE_SEARCHES.length) return '';
  return `<section class="searches" aria-labelledby="searches-title">
        <div class="searches-inner">
          <div class="searches-head">
            <p class="guide-eyebrow">Popular searches</p>
            <h2 class="guide-title" id="searches-title">Start from <strong>what you are after</strong></h2>
          </div>
          <ul class="search-chips" role="list">
          ${searchChips()}
          </ul>
        </div>
      </section>`;
}

function searchPage(s) {
  const heading = s.heading ? `${esc(s.heading)} <strong>in ${esc(s.place)}</strong>` : phraseHeading(cap(s.phrase), s.place);
  const copy = searchCopy(s);
  const lo = s.homes[0];
  const devs = s.items.filter(isDev).length;
  const plain = (h) => h.replace(/<[^>]+>/g, '').replace(/&rsquo;/g, '\u2019').replace(/&amp;/g, '&');
  const description = `${plain(copy[0])} ${s.group === 'area' ? `From ${kes(lo.price)}.` : ''} Compare every layout and price side by side, then book a viewing on WhatsApp.`.replace(/\s+/g, ' ').trim();
  const wa = waLink(`Hello ${BRAND.name}, I'm looking at ${s.phrase.toLowerCase()} on your website. `);
  const facts = [
    ['Listings', `${s.items.length}${devs ? ` <small>(${devs} ${devs === 1 ? 'development' : 'developments'})</small>` : ''}`],
    [s.rent ? 'Rent' : 'Prices', esc(priceSpan(s)).replace(' to ', ' &ndash; ')],
    s.group === 'beds'
      ? ['Areas', esc([...new Set(s.items.map(locLabel))].join(', '))]
      : ['Bedrooms', esc(cap(bedPhrase(s.homes.map((h) => h.beds).filter((b) => b != null)).replace(/ bedroom$/, '')) || '—')],
  ];
  const trail = [['Home', 'index.html'], s.crumb, [cap(s.phrase), s.file]];
  /* The head's photographs are the listings' own covers, each captioned with the listing it
     belongs to and linking to it — never a picture standing in for an area. Distinct
     photographs only: several listings share reel stills. */
  const seenPic = new Set();
  const pics = s.items.filter((l) => {
    const k = photoOf(l.images.cover);
    if (seenPic.has(k)) return false;
    seenPic.add(k);
    return true;
  }).slice(0, 2);
  const others = searchChips(s.file);
  const body = `
  <!-- ============ SEARCH HEAD ============ -->
  <section class="shero" aria-labelledby="search-title">
    <div class="shero-inner">
      ${crumbNav(trail)}
      <div class="shero-grid">
      <div class="shero-main">
      <h1 class="shero-title" id="search-title">${heading}</h1>
      <div class="shero-copy">
        ${copy.map((p) => `<p>${p}</p>`).join('\n        ')}
      </div>
      <dl class="shero-facts">
        ${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('\n        ')}
      </dl>
      <div class="shero-actions">
        <a href="contact.html?intent=viewing#enquire" class="btn-navy" data-enquire-open data-mode="viewing">${ICON.calendar}Book a viewing</a>
        <a href="${wa}" target="_blank" rel="noopener" class="btn-line">${ICON.chat}Ask on WhatsApp</a>
      </div>
      </div>
      <div class="shero-pics" data-count="${pics.length}">
        ${pics.map((l) => { const im = img(l, coverOf(l)); return `<a href="listing-${l.slug}.html" class="shero-pic">
          <img src="${src(im, 800)}" srcset="${srcset(im)}" sizes="(min-width:1024px) 34vw, 0px" width="${im.w}" height="${im.h}" alt="${esc(im.alt)}" loading="lazy" decoding="async" />
          <span class="shero-pic-cap"><strong>${esc(l.name)}</strong>${esc(l.price.label)}</span>
        </a>`; }).join('\n        ')}
      </div>
      </div>
    </div>
  </section>

  <!-- ============ THE LISTINGS ============ -->
  <section class="bg-paper" aria-label="Listings">
    <div class="mx-auto max-w-[1280px] px-6 pb-20 pt-4 lg:px-10 lg:pb-24">
      <div class="dev-grid">
        ${s.items.map((l, k) => propCard(l, k)).join('\n        ')}
      </div>
    </div>
  </section>

  <!-- ============ SIDE BY SIDE ============ -->
  <section id="compare" class="bg-limestone">
    <div class="mx-auto max-w-[1280px] px-6 py-20 lg:px-10 lg:py-24">
      <header class="res-head" data-reveal>
        <p class="wel-eyebrow">Side by side</p>
        <h2 class="wel-title">Every layout, <span>least expensive first</span></h2>
        <p class="wel-lead">${s.homes.length} ${s.homes.length === 1 ? 'layout' : 'layouts'} across ${plural(s.items.length, 'listing')}. Development prices are the developer&rsquo;s current list prices; ask us what is still available on the floor you want.</p>
      </header>
      ${searchTable(s)}
    </div>
  </section>

  <!-- ============ FAQ ============ -->
  <section id="faq" class="bg-paper">
    <div class="mx-auto max-w-[1280px] px-6 py-20 lg:px-10 lg:py-24">
      <div class="faq-wrap">
        <div class="faq-aside" data-reveal>
          <p class="wel-eyebrow">Good to know</p>
          <h2 class="wel-title">Questions <span>buyers ask</span></h2>
          <div class="faq-help">
            <h3>Still have a question?</h3>
            <p>Send it on WhatsApp, or call ${BRAND.phone}.</p>
            <a href="${wa}" target="_blank" rel="noopener">Message us ${ICON.arrow}</a>
          </div>
        </div>
        <div class="faq-list" data-faq>
          ${faqHtml(searchFaq(s))}
        </div>
      </div>
    </div>
  </section>
${others ? `
  <!-- ============ OTHER SEARCHES ============ -->
  <section class="searches" aria-labelledby="searches-title">
    <div class="searches-inner">
      <div class="searches-head">
        <p class="guide-eyebrow">Keep looking</p>
        <h2 class="guide-title" id="searches-title">Other <strong>searches</strong></h2>
      </div>
      <ul class="search-chips" role="list">
          ${others}
      </ul>
    </div>
  </section>
` : ''}
  ${leadForm({
    heading: `Not quite <strong>the right one?</strong>`,
    lead: 'Tell us the area, the size and the budget, and we will send what matches, including anything that is not on the site yet.',
  })}
`;
  return pageShell({
    title: `${titleCase(s.phrase)} from ${kes(lo.price)}${s.rent ? ' a Month' : ''} | ${BRAND.name}`,
    description,
    body,
    current: 'properties',
    path: s.file, image: coverOf(s.items[0]), type: 'website',
    ld: [
      { '@context': 'https://schema.org', '@type': 'CollectionPage', name: cap(s.phrase), url: abs(s.file), description,
        isPartOf: { '@type': 'WebSite', name: BRAND.name, url: abs() }, provider: { '@id': ORG_ID },
        mainEntity: { '@type': 'ItemList', numberOfItems: s.items.length,
          itemListElement: s.items.map((l, i) => ({ '@type': 'ListItem', position: i + 1, url: abs(`listing-${l.slug}.html`), name: l.name })) } },
      crumbs(trail),
    ],
  });
}


/* What sits under Developments, in two groups: [heading, rows]. The client asked for the areas
   — "Kilimani, Kileleshwa, Syokimau, Westlands" — so areas lead.
   An area is listed ONLY where a development actually stands. Kilimani is the case that proves
   why: they have a listing there (PineCrest, a let) but no development, so a Kilimani row under
   Developments would open on an empty page. It appears by itself the day one is added.
   The area rows carry BOTH filters, so they return developments in that area rather than
   everything there. */
function devRows() {
  const byArea = Object.entries(LOCATIONS)
    .map(([k, a]) => [k, a, SHOWCASE.filter((l) => l.location === k).length])
    .filter(([, , n]) => n)
    .map(([k, a, n]) => [`properties.html?purpose=development&location=${k}`, a.label, n]);
  return [
    ['By area', [['developments.html', 'All developments', SHOWCASE.length], ...byArea]],
    ['Each development', SHOWCASE.map((l) => [`listing-${l.slug}.html`, l.name, null])],
  ].filter(([, rows]) => rows.length);
}
const DEV_ROWS = devRows();
const DEV_FLAT = DEV_ROWS.flatMap(([, rows]) => rows);

/* ---------- the desktop bar names what is on sale (client's ask, 2026-12-24) ----------
   He sent another agency's bar — Home · Prime locations · Apartments for sale · Houses for
   sale · Apartment for rent · Office spaces — and the user chose to replace ours with it,
   keeping Developments and Contact. Every category is a filter on properties.html and is
   written ONLY while something answers it, counted the way that filter counts (purposesOf +
   typeKey), so the bar can never open on an empty page: there are no offices today, so there
   is no "Office spaces" until one is listed, and then it appears by itself. Services moved to
   the mobile panel and the footer, which still carry NAV. */
const CATEGORY_DEFS = [
  ['sale', 'apartment', 'Apartments for sale'],
  ['sale', 'house', 'Houses for sale'],
  ['rent', 'apartment', 'Apartments to let'],
  ['rent', 'house', 'Houses to let'],
  [null, 'office', 'Office spaces'],
  [null, 'land', 'Land'],
];
/* Each category may open a short dropdown (client's ask, same day): a sale splits into ready /
   off plan, a let into furnished / unfurnished. A row is written only while stock answers it,
   and the category's own page heads the list, so a listing that says neither is never lost. */
const SPLITS = {
  sale: ['stage', stageOf, [['ready', 'Ready'], ['offplan', 'Off plan']]],
  rent: ['furnish', furnishOf, [['furnished', 'Furnished'], ['unfurnished', 'Unfurnished']]],
};
const CATEGORIES = CATEGORY_DEFS
  .map(([purpose, type, label]) => {
    const href = `properties.html?${purpose ? `purpose=${purpose}&` : ''}type=${type}`;
    const inCat = (l) => typeKey(l) === type && (!purpose || purposesOf(l).includes(purpose));
    const split = SPLITS[purpose];
    const subs = split ? split[2].map(([v, t]) => [`${href}&${split[0]}=${v}`, t, nCount((l) => inCat(l) && split[1](l) === v)]).filter(([, , n]) => n) : [];
    return [href, label, nCount(inCat), subs.length ? [[href, `All ${label.toLowerCase()}`, nCount(inCat)], ...subs] : []];
  })
  .filter(([, , n]) => n);
/* "Prime locations" opens every area that has a listing, after the page that shows them all,
   in two columns once the list is long enough to need them. */
const AREA_ROWS = [['properties.html', 'All properties', LISTINGS.length],
  ...Object.entries(LOCATIONS).filter(([k]) => count(k)).map(([k, a]) => [`properties.html?location=${k}`, a.label, count(k)])];

function mobileGroups() {
  /* The same categories as the desktop bar (2026-12-24), so the two menus name the stock the
     same way; the page itself first, short lets and developments after, each only if stocked. */
  const shortN = nCount((l) => l.purpose === 'rent' && l.term === 'short');
  const devN = nCount((l) => purposesOf(l).includes('development'));
  const props = [
    ['properties.html', 'All listings', LISTINGS.length],
    ...CATEGORIES.flatMap(([href, label, n, subs]) => [[href, label, n], ...subs.slice(1).map(([h, t, m]) => [h, `${label} \u2014 ${t.toLowerCase()}`, m])]),
    ...(shortN ? [['properties.html?purpose=rent&term=short', 'Short-term lets', shortN]] : []),
    ...(devN ? [['properties.html?purpose=development', 'New developments', devN]] : []),
  ].map(([href, label, n]) => mItem(href, label, n));
  // the same rows the desktop panel groups into columns, flat for the accordion
  const devs = DEV_FLAT.map(([href, label, n]) => mItem(href, label, n == null ? undefined : n));
  const areas = Object.entries(LOCATIONS).filter(([k]) => count(k)).map(([k, a]) => mItem(`properties.html?location=${k}`, a.label, count(k)));
  /* [title, items, the NAV key it sits with, replaces that NAV link?]
     A group that replaces its link carries the page itself as its first row, so nothing is
     lost; "Prime locations" has no page of its own, so it sits beside Properties. */
  return [
    ['Properties', props, 'properties', true],
    ['Prime locations', areas, 'properties', false],
    ['Developments', devs, 'developments', true],
  ].filter(([, items]) => items.length > 1);
}
const MOBILE_GROUPS = mobileGroups();

/* variant: 'light'      — solid white bar with a rule, for pages that open on their own content
            'hero'       — transparent over a DARK hero, white links
            'hero-light' — transparent over a LIGHT hero, dark links (the homepage)
   `overlay` decides whether the bar has a ground of its own; `hero` decides the ink. */
export function header(current, variant = 'light') {
  const overlay = variant === 'hero' || variant === 'hero-light';
  const hero = variant === 'hero';
  const link = hero ? 'text-white/80 hover:text-white' : 'text-[#2F5248]';
  // the brand plate is the desktop link home; "Home" stays in the mobile panel and the footer
  /* Properties carries a dropdown on the desktop bar — the client asked for one, pointing at
     "For sale" and "To let". (Retired 2026-12-24 for the category bar — see CATEGORIES.) It was the same rows the mobile branch opened into, so the two
     cannot disagree, and the link itself still goes straight to properties.html for anyone who
     just wants the page. Pure CSS: it opens on hover and on :focus-within, so it works with no
     JavaScript; site.js only adds Escape to close it. The panel is a light one in both header
     variants, because a translucent panel over a photograph is where contrast goes wrong. */
  const deskLink = (href, label, key) =>
    `<a href="${href}"${key === current ? ' aria-current="page"' : ''} class="nav-link whitespace-nowrap text-[12px] font-medium uppercase tracking-[0.06em] ${key === current ? (hero ? 'text-white' : 'text-forest') : link}">${label}${key === 'locations' || (key === 'developments' && DEV_ROWS.length > 1) || (/^cat/.test(key || '') && CATEGORIES[key.slice(3)][3].length) ? `<span class="nav-caret" aria-hidden="true">${ICON.chev}</span>` : ''}</a>`;
  const popList = (rows) => `<ul>
                  ${rows.map(([h, l, n]) => `<li><a class="nav-pop-item" href="${h}"><span>${esc(l)}</span>${n == null ? '' : `<span class="nav-pop-n">${n}</span>`}</a></li>`).join('\n                  ')}
                </ul>`;
  /* Properties opens one plain list; Developments opens two columns, because its rows answer
     two different questions (which area, or which building) and a single 10-row list makes you
     read all of it to find either. The headings are the only labels in the bar — they earn
     their place by naming what each column is for. */
  const half = Math.ceil(AREA_ROWS.length / 2);
  const menus = {
    locations: [AREA_ROWS.length > 8 ? [[null, AREA_ROWS.slice(0, half)], [null, AREA_ROWS.slice(half)]] : [[null, AREA_ROWS]], AREA_ROWS.length > 8],
    developments: [DEV_ROWS.length > 1 && DEV_ROWS, true],
  };
  const DESK = [
    ['properties.html', 'Prime locations', 'locations'],
    ...CATEGORIES.map(([href, label, , subs], i) => [href, label, `cat${i}`, subs]),
    ['developments.html', 'Developments', 'developments'],
    ['contact.html', 'Contact', 'contact'],
  ];
  DESK.forEach(([, , key, subs]) => { if (subs && subs.length) menus[key] = [[[null, subs]], false]; });
  const desk = DESK.map(([href, label, key]) => {
    const [groups, wide] = menus[key] || [];
    if (!groups) return deskLink(href, label, key);
    return `<div class="nav-menu">
            ${deskLink(href, label, key)}
            <div class="nav-pop${wide ? ' nav-pop--wide' : ''}${key === 'developments' ? ' nav-pop--end' : ''}">
              ${groups.map(([title, rows]) => `<div class="nav-pop-col">
                ${title ? `<p class="nav-pop-head">${esc(title)}</p>` : ''}
                ${popList(rows)}
              </div>`).join('\n              ')}
            </div>
          </div>`;
  }).join('\n          ');
  /* The mobile panel is not the desktop row repeated: the client asked for an expandable menu
     (VorsaGroup's shape — Buy/Rent/Prime locations opening into sub-items). Plain links stay
     plain; the three branches below come from mobileGroups(), which is derived from LISTINGS,
     so a branch only exists when something sits behind it. Built from <details>, so it opens
     and closes with no JavaScript. */
  const mob = NAV.map(([href, label, key]) => {
    const grp = MOBILE_GROUPS.filter(([, , under]) => under === key);
    const det = ([title, items, , replaces]) => `<details class="mnav-group"${replaces && key === current ? ' open' : ''}>
            <summary class="mnav-sum">${esc(title)}<span class="mnav-chev" aria-hidden="true">${ICON.chev}</span></summary>
            <ul class="mnav-sub">
              ${items.join('\n              ')}
            </ul>
          </details>`;
    const rows = grp.some(([, , , r]) => r)
      ? grp.map(det)
      : [`<a href="${href}"${key === current ? ' aria-current="page"' : ''} class="mnav-link${key === current ? ' is-current' : ''}">${label}</a>`, ...grp.map(det)];
    return rows.join('\n          ');
  }).join('\n          ');
  return `<header class="${overlay ? `site-header--hero${hero ? ' site-header--dark' : ''} relative z-40` : 'relative z-40 border-b border-line bg-white'}">
      <div class="mx-auto flex h-24 max-w-[1400px] items-center justify-between px-6 lg:px-10">
        <a href="index.html" class="brand-plate" aria-label="${esc(BRAND.name)} — home">${lockup()}</a>
        <nav class="hidden items-center gap-6 xl:flex 2xl:gap-8" aria-label="Primary">
          ${desk}
        </nav>
        ${/* No "Book a viewing" button on the desktop bar since the category bar (2026-12-24): the
             six links fill the 1400px header, and every listing and the mobile panel carry it. */''}
        <button id="nav-toggle" aria-expanded="false" aria-controls="nav-panel" class="inline-flex h-11 w-11 items-center justify-center ${hero ? 'text-white' : 'text-forest'} xl:hidden" aria-label="Open menu">
          <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
        </button>
      </div>
      <div id="nav-panel" class="hidden ${hero ? 'border-t border-white/10 bg-deep/95' : 'border-t border-line bg-white'} px-6 pb-8 pt-4 xl:hidden">
        <nav class="mnav${hero ? ' mnav--dark' : ''}" aria-label="Mobile">
          ${mob}
          <a href="${VIEWING}" class="${hero ? 'btn-gold' : 'btn-navy'} mt-4 w-fit">${ICON.calendar}Book a viewing</a>
        </nav>
      </div>
    </header>`;
}

/* ---------- footer ---------- */
const WA_GENERAL = waLink('Hello, I found you through your website. ');
const socialLinks = (cls) => Object.entries(BRAND.social).filter(([, u]) => u).map(([k, u]) =>
  `<a href="${u}" target="_blank" rel="noopener" class="${cls}" aria-label="${esc(BRAND.name)} on ${SOCIAL_LABEL[k] || k}">${ICON[k] || ''}</a>`).join('\n            ');

export function footer() {
  /* Every area the firm covers, not only the ones with a filter behind them: the client asked
     for the full list down here. An area with listings is a link carrying its count; one
     without is plain text, because a link into a filter that returns nothing is a dead end.
     Same rule as the "Where we work" band — one list, AREAS, so the two cannot disagree. */
  const byLabel = Object.fromEntries(Object.entries(LOCATIONS).map(([k, v]) => [v.label.toLowerCase(), k]));
  // One block, headed Nairobi: AREAS is one list and every name on it is a Nairobi area. This
  // used to loop over REGIONS and would print the whole list again under each new region.
  const locs = [REGIONS.nairobi].map((rl) => {
    const items = AREAS.map((label) => {
      const key = byLabel[label.toLowerCase()];
      const n = key ? count(key) : 0;
      return n
        ? `<li><a href="properties.html?location=${key}" class="group flex items-baseline justify-between gap-4 text-white/75 transition-colors duration-300 hover:text-white"><span>${esc(label)}</span><span class="text-[12px] text-white/60 group-hover:text-gold">${n}</span></a></li>`
        // white/60 is 5.78:1 on the footer's deep green and clears AA; white/45 was 3.96:1.
        // It still reads quieter than the white/75 links beside it, which is the point.
        : `<li class="text-white/60">${esc(label)}</li>`;
    }).join('\n              ');
    return `<p class="mt-6 text-[11px] font-semibold uppercase tracking-[0.2em] text-gold">${rl}</p>
            <ul class="mt-3 space-y-2.5 text-sm">
              ${items}
            </ul>`;
  }).join('\n            ');
  return `<footer class="bg-deep text-white">
    <div class="mx-auto max-w-[1280px] px-6 pb-10 pt-20 lg:px-10">
      <div class="grid gap-14 pb-16 sm:grid-cols-2 lg:grid-cols-12 [&>div]:min-w-0">
        <div class="sm:col-span-2 lg:col-span-4">
          <a href="index.html" class="brand-lockup brand-lockup--footer" aria-label="${esc(BRAND.name)} — home">${lockup('footer')}</a>
          <p class="mt-7 text-[11px] font-semibold uppercase tracking-[0.28em] text-gold">${BRAND.services.map(esc).join(' <span class="mx-1.5 text-white/30">&middot;</span> ')}</p>
          <p class="mt-5 max-w-sm text-sm leading-[1.8] text-white/60">${esc(BRAND.summary)}</p>
        </div>
        <div class="lg:col-span-2">
          <h3 class="text-[12px] font-semibold uppercase tracking-[0.2em] text-white/60">Explore</h3>
          <ul class="mt-6 space-y-4 text-sm">
            ${NAV.map(([href, label]) => `<li><a href="${href}" class="text-white/75 transition-colors duration-300 hover:text-white">${label}</a></li>`).join('\n            ')}
          </ul>
        </div>
        <div class="lg:col-span-3">
          <h3 class="text-[12px] font-semibold uppercase tracking-[0.2em] text-white/60">Locations</h3>
            ${locs}
        </div>
        <div class="lg:col-span-3">
          <h3 class="text-[12px] font-semibold uppercase tracking-[0.2em] text-white/60">Get in touch</h3>
          <p class="mt-6 text-sm leading-[1.8]">
            <a href="tel:${BRAND.phoneTel}" class="block text-[19px] font-medium tracking-[0.01em] text-white transition-colors duration-300 hover:text-gold">${BRAND.phone}</a>
            <a href="${WA_GENERAL}" target="_blank" rel="noopener" class="mt-2 inline-flex items-center gap-2 text-white/75 transition-colors duration-300 hover:text-white"><span class="h-4 w-4 text-gold">${ICON.chat}</span>Message on WhatsApp</a>
            <a href="mailto:${BRAND.email}" class="mt-1 flex items-center gap-2 text-white/75 transition-colors duration-300 hover:text-white"><span class="h-4 w-4 text-gold">${ICON.mail}</span>${BRAND.email}</a>
          </p>
          <p class="mt-5 text-[13px] leading-[1.7] text-white/60">${BRAND.office.map(esc).join('<br />')}</p>
          <div class="mt-7 flex flex-wrap gap-5" aria-label="Social media">
            ${socialLinks('text-white/60 transition-colors duration-300 hover:text-gold')}
          </div>
        </div>
      </div>
      ${LIVE_SEARCHES.length ? `<nav class="foot-searches" aria-labelledby="foot-searches-title">
        <h3 id="foot-searches-title" class="text-[12px] font-semibold uppercase tracking-[0.2em] text-white/60">Popular searches</h3>
        <ul role="list">
          ${LIVE_SEARCHES.map((x) => `<li><a href="${x.file}">${esc(cap(x.phrase))}</a></li>`).join('\n          ')}
        </ul>
      </nav>` : ''}
      <div class="flex flex-col items-center justify-between gap-4 border-t border-white/10 py-7 text-center text-xs text-white/60 sm:flex-row sm:text-left">
        <p>&copy; <span id="year">2026</span> ${esc(BRAND.name)}. All rights reserved. <a href="privacy.html" class="whitespace-nowrap underline decoration-white/30 underline-offset-4 transition-colors duration-300 hover:text-white">Privacy and cookies</a></p>
        <p>${esc(BRAND.disclaimer)}</p>
      </div>
    </div>
  </footer>`;
}

/* ---------- cards ---------- */
/* Featured developments: the tall image cards on the homepage's horizontal track. */
export function projCard(l) {
  const im = img(l, l.images.portrait || coverOf(l));
  return `<a href="listing-${l.slug}.html" class="proj-card group" aria-label="${esc(l.name)}, ${esc(locLabel(l))} — ${esc(l.price.label)}">
            <div class="proj-media">
              <img class="proj-img" src="${src(im, 800)}" srcset="${srcset(im)}" sizes="(min-width:1024px) 31vw, (min-width:640px) 48vw, 87vw" width="${im.w}" height="${im.h}" alt="${esc(im.alt)}" loading="lazy" decoding="async" />
              <div class="proj-tint" aria-hidden="true"></div>
              <div class="proj-scrim" aria-hidden="true"></div>
              <span class="proj-status" data-status="type">${esc(l.status)} &middot; ${esc(locLabel(l))}</span>
              <div class="proj-caption">
                <h3 class="proj-name">${esc(l.name)}</h3>
                <p class="proj-loc">${ICON.pin}${esc(l.address)}</p>
                <p class="proj-price">${esc(l.price.label)}</p>
              </div>
              <span class="proj-open" aria-hidden="true">${ICON.arrow}</span>
            </div>
          </a>`;
}

/* Every property and development: image, status, type, location, three figures, price,
   and its own WhatsApp button (the client asked for one on every property, 2026-12-05).
   The card is an <article>, not one big <a>: a link cannot be nested inside a link, so the
   title carries a stretched link that covers the card and the WhatsApp button sits above it. */
/* The "Also available" line on a card (client's ask, 2026-12-24: "Also available: 1, 2, 3 & 4
   bedrooms … depending on the development"). His own words from the dashboard box win. Left
   blank, it is written from the listing's unit table, but only when that table holds two or
   more bedroom sizes — one size is already the card's own bedroom figure. Nothing is written
   for a listing with neither: a line that guessed would be a claim about stock. */
export function bedSizesOf(l) {
  const set = new Set();
  for (const u of l.units || []) {
    const n = String(u.name || '');
    if (/studio/i.test(n)) set.add(0);
    const m = n.match(/(\d+)\s*-?\s*(?:b(?:e?d|r)\b|bed|bedr)/i) || n.match(/^\s*(\d+)\s*$/);
    if (m) set.add(Number(m[1]));
  }
  return [...set].sort((a, b) => a - b);
}
export function alsoLine(l) {
  if (l.alsoAvailable) return l.alsoAvailable;
  const sizes = bedSizesOf(l);
  if (sizes.length < 2) return '';
  const words = sizes.map((n) => (n === 0 ? 'Studio' : String(n)));
  return `${words.slice(0, -1).join(', ')} & ${words.at(-1)} bedrooms`;
}

/* What every WhatsApp button about a listing says: the listing, then its page on a line of its own
   (client's ask, 2027-01-01), so the firm can open it and WhatsApp shows its photograph. */
const listingUrl = (l) => abs(`listing-${l.slug}.html`);
const waListing = (l, opening) => waLink(`${opening}\n${listingUrl(l)}\n\n`);

export function propCard(l, i = 0, { reveal = true } = {}) {
  const also = alsoLine(l);
  const im = img(l, coverOf(l));
  const wa = waListing(l, `Hello ${BRAND.name}, I'm interested in ${called(l)}.`);
  return `<article class="dev-card" data-dev-card data-purpose="${purposesOf(l).join(' ')}"${l.purpose === 'rent' && l.term ? ` data-term="${l.term}"` : ''}${stageOf(l) ? ` data-stage="${stageOf(l)}"` : ''}${furnishOf(l) ? ` data-furnish="${furnishOf(l)}"` : ''} data-location="${l.location}" data-type="${typeKey(l)}" data-beds="${maxBeds(l)}" data-pmin="${priceRange(l)[0]}" data-pmax="${priceRange(l)[1]}"${reveal ? ` data-reveal style="--reveal-delay:${(i % 3) * 80}ms"` : ''}>
          <div class="dev-media">
            <img class="dev-img" src="${src(im, 640)}" srcset="${srcset(im)}" sizes="(min-width:1024px) 31vw, (min-width:640px) 46vw, 92vw" width="${im.w}" height="${im.h}" alt="${esc(im.alt)}" loading="lazy" decoding="async" />
            <span class="card-badge" data-tone="${tone(l)}">${esc(l.status)}</span>
          </div>
          <div class="dev-body">
            <div class="dev-top">
              <span class="dev-status"><i aria-hidden="true"></i>${esc(l.type)} &middot; ${esc(locLabel(l))}</span>
              <span class="dev-open" aria-hidden="true">${ICON.arrowUp}</span>
            </div>
            ${also ? `<p class="dev-also">Also available: <b>${esc(also)}</b></p>` : ''}
            <h3 class="dev-name"><a class="dev-link" href="listing-${l.slug}.html" aria-label="${esc(l.name)}, ${esc(l.type)} in ${esc(locLabel(l))} — ${esc(l.price.label)}. View the ${ctaWord(l)}.">${esc(l.name)}</a></h3>
            <p class="dev-loc">${ICON.pin}${esc(l.address)}</p>
            <div class="dev-divider" aria-hidden="true"></div>
            ${spec(l.facts.map(onRequest), { variant: 'light', compact: true })}
            <div class="dev-foot">
              <p class="dev-price">${esc(l.price.label)}</p>
              <span class="dev-explore">View ${ctaWord(l)} <span class="arrow" aria-hidden="true">&#10230;</span></span>
            </div>
            <a class="dev-wa" href="${wa}" target="_blank" rel="noopener" aria-label="Ask about ${esc(l.name)} on WhatsApp">${ICON.chat}Have questions? Enquire on WhatsApp today</a>
          </div>
        </article>`;
}

/* Developments page: one wide showcase row per development, with its build progress. */
export function devShowcase(l, i) {
  const im = img(l, coverOf(l));
  // a property shown here may have no unit table at all
  const units = l.units || [];
  const avail = unitSum(units, 'available');
  const total = unitSum(units, 'total');
  const homes = units.length ? plural(units.length, 'layout')
    : given(l.beds) ? `${esc(l.beds)} bedroom${l.beds === '1' ? '' : 's'}` : esc(l.type);
  const c = l.construction;
  return `<article class="show-row${i % 2 ? ' is-flipped' : ''}" data-reveal>
          <a href="listing-${l.slug}.html" class="show-media" tabindex="-1" aria-hidden="true">
            <img src="${src(im, 1080)}" srcset="${srcset(im)}" sizes="(min-width:1024px) 52vw, 100vw" width="${im.w}" height="${im.h}" alt="" loading="lazy" decoding="async" />
            <span class="card-badge" data-tone="dev">${esc(l.status)}</span>
          </a>
          <div class="show-body">
            <p class="show-eyebrow">${esc(l.type)} &middot; ${esc(locLabel(l))}</p>
            <h2 class="show-name"><a href="listing-${l.slug}.html">${esc(l.name)}</a></h2>
            <p class="show-loc">${ICON.pin}${esc(l.address)}</p>
            <p class="show-desc">${esc(summaryOf(l))}</p>
            ${c ? `<div class="show-progress" role="img" aria-label="Construction ${c.percent}% complete">
              <div class="show-progress-top"><span>${esc(c.stage)}</span><b>${c.percent}%</b></div>
              <div class="cons-bar"><span style="--p:${c.percent}%"></span></div>
            </div>` : ''}
            <dl class="show-facts">
              <div><dt>Prices</dt><dd>${esc(l.price.label)}</dd></div>
              <div><dt>Homes</dt><dd>${avail != null ? `${avail} of ${total} available` : homes}</dd></div>
              ${isDev(l) || l.completion ? `<div><dt>Completion</dt><dd>${esc((c && c.completion) || l.completion || 'Ask us')}</dd></div>`
                : `<div><dt>Status</dt><dd>${esc(l.status)}</dd></div>`}
            </dl>
            <div class="show-actions">
              <a href="listing-${l.slug}.html" class="btn-navy">View development ${ICON.arrow}</a>
              <a href="${waListing(l, `Hello ${BRAND.name}, I'm interested in ${called(l)}.`)}" target="_blank" rel="noopener" class="btn-line" aria-label="Ask about ${esc(l.name)} on WhatsApp">${ICON.chat}WhatsApp</a>
              <a href="contact.html?intent=development&amp;listing=${l.slug}#enquire" class="rule-link inline-flex items-center gap-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-forest" data-enquire-open data-development="${esc(l.name)}">Register interest <span class="arrow" aria-hidden="true">&#10230;</span></a>
            </div>
          </div>
        </article>`;
}

/* ---------- the enquiry card beside every listing (client's ask, 2026-12-29) ----------
   "Is it possible to have something like this next to each listing", with another agency's page:
   a short form level with the photographs, staying in view while the page is read. On a phone
   there is no beside, so it comes straight after the photographs and figures: it used to follow the
   write-up, up to eleven screens down, and the client took it for missing (2027-01-01). It took over from the contact block that stood in this column.

   It asks for four things and insists on none: WhatsApp already tells the firm who is writing.
   The hand-off is the lead form's, in site.js. The opening hours are the firm's own
   (BRAND.hours). */
const askWord = (l) => (ctaWord(l) === 'property' ? 'home' : ctaWord(l));
const called = (l) => `${l.name} (${locLabel(l)}, ref ${l.ref})`;
function askCard(l) {
  const field = (label, input, more = '') => `<label class="ask-field${more}">${input}<span>${label}</span></label>`;
  return `<div class="ask">
          <h2 class="ask-title" id="ask-title">Enquire about <strong>this ${askWord(l)}</strong></h2>
          <p class="ask-what"><b>${esc(l.price.label)}</b> <span>${esc(locLabel(l))}</span></p>
          <form class="ask-form" data-lead-form data-listing="${esc(l.name)}" data-lead-opening="${esc(`I'm interested in ${called(l)}.`)}" data-lead-link="${listingUrl(l)}" aria-labelledby="ask-title" novalidate>
            ${field('Your name', '<input type="text" name="name" autocomplete="name" placeholder=" " />')}
            ${field('Phone or WhatsApp', '<input type="tel" name="phone" autocomplete="tel" inputmode="tel" placeholder=" " />')}
            ${field('Email (optional)', '<input type="email" name="email" autocomplete="email" inputmode="email" placeholder=" " />')}
            ${field('Anything you want to ask', '<textarea name="message" rows="3" placeholder=" "></textarea>', ' ask-field--area')}
            <button type="submit" class="lead-submit">${ICON.chat}Send on WhatsApp</button>
          </form>
          <p class="ask-note">WhatsApp opens with your message written out.</p>
          <ul class="ask-more" role="list">
            <li><a href="tel:${BRAND.phoneTel}" aria-label="Call ${esc(BRAND.name)} on ${esc(BRAND.phone)}">${ICON.phone}${esc(BRAND.phone)}</a></li>
            <li><a href="mailto:${BRAND.email}" aria-label="Email ${esc(BRAND.name)}">${ICON.mail}Email</a></li>
            <li><a href="contact.html?intent=viewing&amp;listing=${l.slug}#enquire" data-enquire-open data-mode="viewing" data-development="${esc(l.name)}">${ICON.calendar}Book a ${isDev(l) ? 'site visit' : 'viewing'}</a></li>
            <li class="ask-hours">${BRAND.hours.map(esc).join(', ')}</li>
          </ul>
        </div>`;
}

/* ---------- listing page parts ---------- */
/* `caption` is the listing's `imagery` note, printed over the frame. It exists for one reason:
   a development that has not been built yet is illustrated with the developer's renders, and a
   rooftop pool at sunset must not be mistaken for a photograph of somewhere you can visit.
   Set `imagery` on the listing (Embassy Residence does) and every gallery frame says so; the
   alt text of each render says so too, for anyone who cannot see the label. */
function gallery(l, names, start, label, { caption = '' } = {}) {
  /* A gallery frame is the one image a listing can lose and still be a listing: the cover
     carries the card, the share image and the page hero, but a frame is one picture in a
     carousel. img() throws on anything missing, which is right for the cover and wrong here —
     on 2026-12-17 a Publish left three gallery names in content.json with no manifest entry
     behind them (photographs deleted, or an upload that did not finish), and the generator
     refused to build the whole site, so a fourteenth listing never reached the public pages
     and a fortnight of other work sat behind it. Drop the frame, say so loudly in the build
     log, and keep going. A gallery with NOTHING usable still throws — that is a broken
     listing, not a missing picture. Duplicates are dropped too: the same Publish listed one
     photograph twice, which would have shown as two identical slides. */
  /* A listing created in the dashboard with ONE photograph has that photograph as its cover
     and an empty gallery — the first upload becomes the cover, only later ones join the
     gallery. On 2026-12-21 the client published exactly that and the throw below refused to
     build the whole site, so his listing never went live. An empty gallery is a real state,
     not a broken one: show the cover as the only frame. */
  if (!names.length && l.images && l.images.cover) names = [coverOf(l)];
  const seen = new Set();
  const usable = names.filter((n) => {
    if (seen.has(n)) { console.warn(`  ! ${l.slug}: gallery lists "${n}" twice — showing it once`); return false; }
    seen.add(n);
    if (MANIFEST[n]) return true;
    console.warn(`  ! ${l.slug}: gallery image "${n}" is in no manifest — dropping that frame`);
    return false;
  });
  if (!usable.length) throw new Error(`${l.slug}: not one gallery image is in a manifest — re-upload them in the dashboard`);
  const order = usable.map((_, k) => usable[(start + k) % usable.length]).map((n) => img(l, n));
  const slides = order.map((im, k) =>
    `<img class="res-slide${k === 0 ? ' is-active' : ''}" loading="lazy" decoding="async" src="${src(im)}" srcset="${srcset(im)}" sizes="(min-width:1024px) 50vw, 100vw" width="${im.w}" height="${im.h}" alt="${esc(im.alt)}" />`).join('\n                ');
  const multi = order.length > 1;
  return `<div class="res-gallery" data-gallery>
            <div class="res-frame">
              <div class="res-slides">
                ${slides}
              </div>
              ${multi ? `<button type="button" class="res-arrow res-arrow-prev" data-gallery-prev aria-label="Previous image">${ICON.prev}</button>
              <button type="button" class="res-arrow res-arrow-next" data-gallery-next aria-label="Next image">${ICON.next}</button>` : ''}
              <button type="button" class="res-expand" data-gallery-full aria-label="View ${esc(label)} images full screen">${ICON.expand}</button>
              ${caption ? `<span class="res-caption" aria-hidden="true">${esc(caption)}</span>` : ''}
              ${multi ? '<div class="res-bar" data-gallery-bar aria-hidden="true"><span></span></div>' : ''}
            </div>
            <p class="sr-only" aria-live="polite" data-gallery-status>Image 1 of ${order.length}</p>
          </div>`;
}

function unitRow(l, u, k) {
  const dark = k % 2 === 1;
  const sold = u.available === 0;
  const bedsText = u.beds === 0 ? 'Studio' : plural(u.beds, 'bedroom');
  return `<article class="res-row${dark ? ' is-dark' : ''}" data-reveal${k ? ` style="--reveal-delay:${Math.min(k, 3) * 60}ms"` : ''}>
          <div class="res-copy">
            <div class="res-badges">
              ${u.available == null ? '' : `<span class="res-badge${sold ? ' is-sold' : ''}">${sold ? 'Sold out' : `${u.available} of ${u.total} available`}</span>`}${u.detail ? `<span class="res-badge res-badge-out">${esc(u.detail)}</span>` : ''}
            </div>
            <h3 class="res-name">${esc(u.name)}</h3>
            <div class="res-rule" aria-hidden="true"></div>
            <div class="res-figs">
              <p class="res-fig"><span class="res-from">Layout</span><span class="res-amount res-amount--sm">${bedsText}${u.baths ? ` &middot; ${plural(u.baths, 'bath')}` : ''}</span></p>
              <p class="res-fig"><span class="res-from">Floor area</span><span class="res-amount">${esc(u.size)}${u.sizeAlt ? `<small>${esc(u.sizeAlt)}</small>` : ''}</span></p>
              <p class="res-fig"><span class="res-from">${sold ? 'Last price' : 'Price from'}</span><span class="res-amount">${esc(u.price)}</span></p>
            </div>
            <div class="res-ctas">
              <a href="contact.html?intent=development&amp;listing=${l.slug}#enquire" class="wel-cta res-cta" data-enquire-open data-development="${esc(l.name)}" data-residence="${esc(u.name)}">${ICON.chat}${sold ? 'Join the waiting list' : 'Ask about this home'}</a>
              ${u.plan ? `<a href="#plans" class="res-plan-link" data-plan-go="${u.plan}">Floor plan <span class="arrow" aria-hidden="true">&#10230;</span></a>` : ''}
            </div>
          </div>
          ${gallery(l, l.images.gallery, k, u.name, { caption: l.imagery || '' })}
        </article>`;
}

/* Unit types on a PROPERTY — one building with more than one kind of home (Muthangari
   Residency: a 2-bedroom and a 3-bedroom + DSQ, each with its own rent). Entered in the
   dashboard, where cleanUnits() has already put every price into "KES 120K a month" form.
   A development's units are the per-layout rows with floor plans; this is only the table. */
const propUnits = (l) => (!isDev(l) && Array.isArray(l.units) ? l.units.filter((u) => u && u.name) : []);
function unitTypes(l) {
  const units = propUnits(l);
  if (!units.length) return '';
  const hasSize = units.some((u) => u.size);
  const hasPrice = units.some((u) => u.price);
  const priceHead = l.purpose === 'rent' ? 'Rent' : 'Price';
  return `
  <!-- ============ UNIT TYPES ============ -->
  <section id="units" class="bg-paper">
    <div class="mx-auto max-w-[1280px] px-6 py-20 lg:px-10 lg:py-24">
      <header class="res-head" data-reveal>
        <p class="wel-eyebrow">Unit types</p>
        <h2 class="wel-title">${numWord(units.length)} ${units.length === 1 ? 'kind of home' : 'kinds of home'}, <span>${l.purpose === 'rent' ? 'to let' : 'for sale'}</span></h2>
      </header>
      <table class="utable" data-reveal>
        <thead><tr><th scope="col">Home</th>${hasSize ? '<th scope="col">Size</th>' : ''}${hasPrice ? `<th scope="col">${priceHead}</th>` : ''}<th scope="col"><span class="sr-only">Enquire</span></th></tr></thead>
        <tbody>
          ${units.map((u) => `<tr>
            <th scope="row">${esc(u.name)}</th>${hasSize ? `<td data-label="Size">${esc(u.size || '—')}</td>` : ''}${hasPrice ? `<td data-label="${priceHead}" class="utable-price">${esc(u.price || 'On request')}</td>` : ''}
            <td class="utable-act"><a href="${waListing(l, `Hello, I'm interested in the ${u.name} at ${called(l)}.`)}" target="_blank" rel="noopener" class="utable-wa">${ICON.chat}Ask about this</a></td>
          </tr>`).join('\n          ')}
        </tbody>
      </table>
    </div>
  </section>`;
}

function plansSection(l) {
  const plans = [];
  for (const u of l.units) {
    if (!u.plan) continue;
    const p = plans.find((x) => x.key === u.plan);
    if (p) p.units.push(u); else plans.push({ key: u.plan, units: [u] });
  }
  if (!plans.length) return '';
  const tabLabel = (p) => p.units.length > 1 ? `Typical layout, ${p.units[0].beds}–${p.units[p.units.length - 1].beds} bedrooms` : p.units[0].name;
  return `
  <!-- ============ FLOOR PLANS ============ -->
  <section id="plans" class="bg-limestone scroll-mt-24">
    <div class="mx-auto max-w-[1280px] px-6 py-20 lg:px-10 lg:py-24">
      <header class="res-head" data-reveal>
        <p class="wel-eyebrow">Floor plans</p>
        <h2 class="wel-title">${numWord(plans.length)} ${plans.length === 1 ? 'layout' : 'layouts'}, <span>room by room</span></h2>
        <p class="wel-lead">Illustrative layouts. Ask for the architect&rsquo;s plans with dimensions for the unit you are considering.</p>
      </header>
      <div class="plan-wrap" data-plans data-reveal>
        <div class="plan-tabs" role="tablist" aria-label="Floor plans">
          ${plans.map((p, k) => `<button type="button" role="tab" id="plan-tab-${p.key}" aria-controls="plan-${p.key}" aria-selected="${k === 0}" tabindex="${k === 0 ? 0 : -1}" class="plan-tab${k === 0 ? ' is-active' : ''}" data-plan-tab="${p.key}">${esc(tabLabel(p))}</button>`).join('\n          ')}
        </div>
        ${plans.map((p, k) => `<div class="plan-panel" role="tabpanel" id="plan-${p.key}" aria-labelledby="plan-tab-${p.key}"${k ? ' hidden' : ''}>
          <div class="plan-figure">${planSvg(p.key, p.units.map((u) => u.name).join(', '))}</div>
          <div class="plan-side">
            ${p.units.map((u) => `<div class="plan-unit"><h3>${esc(u.name)}</h3><p>${esc(u.size)}${u.sizeAlt ? ` &middot; ${esc(u.sizeAlt)}` : ''}</p><p class="plan-price">${esc(u.price)}</p></div>`).join('\n            ')}
            <a href="contact.html?intent=development&amp;listing=${l.slug}#enquire" class="wel-cta" data-enquire-open data-development="${esc(l.name)}" data-residence="${esc(p.units[0].name)}">${ICON.layers}Request full plans</a>
          </div>
        </div>`).join('\n        ')}
      </div>
    </div>
  </section>`;
}

function constructionSection(l) {
  const c = l.construction;
  return `
  <!-- ============ CONSTRUCTION ============ -->
  <section id="progress" class="bg-deep text-white">
    <div class="mx-auto max-w-[1280px] px-6 py-20 lg:px-10 lg:py-24">
      <div class="cons-grid">
        <div data-reveal>
          <p class="text-xs font-semibold uppercase tracking-[0.28em] text-gold">Construction progress</p>
          <h2 class="mt-5 max-w-xl font-display text-[32px] leading-[1.08] tracking-[-0.03em] text-white sm:text-[44px]"><strong class="text-gold">${c.percent}% complete,</strong> handover ${esc(c.completion)}.</h2>
          <p class="mt-6 max-w-md text-[15px] leading-[1.75] text-white/70">Current stage: ${esc(c.stage)}. Buyers receive a construction update with photographs every month.</p>
          <div class="cons-meter" role="img" aria-label="${c.percent}% complete">
            <div class="cons-bar cons-bar--dark"><span style="--p:${c.percent}%"></span></div>
            <div class="cons-scale" aria-hidden="true"><span>0</span><span>50</span><span>100%</span></div>
          </div>
        </div>
        <ol class="cons-steps" data-reveal style="--reveal-delay:120ms">
          ${c.milestones.map(([name, when, state]) => `<li class="cons-step${state ? ` is-${state}` : ''}"><span class="cons-dot" aria-hidden="true"></span><p class="cons-name">${esc(name)}</p><p class="cons-when">${esc(when)}${state === 'done' ? ' <span class="sr-only">(complete)</span>' : state === 'now' ? ' <span class="sr-only">(current stage)</span>' : ''}</p></li>`).join('\n          ')}
        </ol>
      </div>
    </div>
  </section>`;
}

function faq(l) {
  const items = isDev(l) ? [
    ...(l.construction ? [['When will it be finished?', `${l.name} is ${l.construction.percent}% complete (${l.construction.stage.toLowerCase()}), with handover planned for ${l.construction.completion}. Buyers receive a progress report with photographs every month.`]]
      : l.completion ? [['When will it be finished?', `${l.name} completes in ${l.completion}. Ask us for the current build status and the handover date for the unit you are looking at.`]] : []),
    ...(l.payment ? [['Can I pay in instalments?', `Yes. ${l.payment.map(([p, , w]) => `${p} ${w}`).join(', ')}.${l.paymentNote ? ` ${l.paymentNote}` : ''}`]]
      : [['Can I pay in instalments?', 'Payment terms are set by the developer and depend on how far the build has progressed. Message us for the plan on the unit you want.']]),
    ['What does buying off-plan involve?', 'You reserve a specific unit, sign a sale agreement and pay in stages as the building rises. Your deposit is protected under the sale agreement, and the title is transferred at handover.'],
    ['Can I visit the site?', `Yes. Book a site visit and we will walk you through the site and the available units.`],
    ['Can I buy from abroad?', 'Yes. Many buyers sign and pay remotely. We run video viewings and send documents for electronic signature.'],
  ] : l.purpose === 'rent' ? [
    ['What do I pay before moving in?', l.category === 'commercial' ? 'Typically a deposit of three months’ rent, the first quarter’s rent and service charge in advance, and stamp duty on the lease.' : 'Typically a deposit of two months’ rent plus the first month’s rent, paid when the lease is signed.'],
    ['How long is the lease?', `${l.tenure || 'Twelve months'}. Longer leases can be agreed with the landlord.`],
    ['Can I view it?', 'Yes. Book a viewing and we will confirm a time, usually within a day.'],
    ['Who looks after repairs?', 'We manage the property for the landlord: report anything to us and we arrange the repair.'],
  ] : [
    ['Is the price negotiable?', 'Make an offer through us and we will put it to the owner in writing.'],
    ['What does buying involve?', 'An accepted offer, a sale agreement drawn up by the lawyers, a deposit (usually 10%), searches and consents, then the balance and the transfer of title.'],
    ['Can I view it?', 'Yes. Book a viewing and we will confirm a time, usually within a day. Video viewings are available for buyers abroad.'],
    ['Can I get a mortgage on it?', l.category === 'land' ? 'Some banks lend against land with a clean freehold title; we can introduce you to lenders.' : 'Yes. We can introduce you to mortgage lenders and help you with what they need.'],
  ];
  return items.map(([q, ans], i) => `<div class="faq-item${i === 0 ? ' is-open' : ''}" data-reveal style="--reveal-delay:${i * 45}ms">
            <button type="button" class="faq-q" data-faq-toggle aria-expanded="${i === 0}" aria-controls="faq-a-${i}" id="faq-q-${i}">
              <span>${q}</span>
              <span class="faq-icon" aria-hidden="true"></span>
            </button>
            <div class="faq-a" id="faq-a-${i}" role="region" aria-labelledby="faq-q-${i}" aria-hidden="${i !== 0}">
              <div class="faq-a-inner"><p>${ans}</p></div>
            </div>
          </div>`).join('\n          ');
}

function pageShell({ title, description, preload = '', body, current, path, image, type, ld }) {
  return `<!doctype html>
<html lang="en" class="scroll-smooth">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  ${headMeta(title, description, { path, image, type, ld })}
  <!-- GENERATED by scripts/build-pages.mjs from scripts/site-data.mjs — edit the data, not this file. -->
  ${preload}
  <link rel="preload" as="font" type="font/woff2" href="assets/fonts/Montserrat-var-latin.woff2" crossorigin />
  <link rel="preload" as="font" type="font/woff2" href="assets/fonts/Inter-var-latin.woff2" crossorigin />
  <link rel="stylesheet" href="assets/fonts.css?v=${V}" />
  <link rel="stylesheet" href="assets/tailwind.css?v=${V}" />
  <link rel="stylesheet" href="assets/components.css?v=${V}" />
  <link rel="stylesheet" href="assets/listing-sections.css?v=${V}" />
</head>
<body class="bg-paper font-sans text-ink">

  <!-- ============ NAV ============ -->
  ${header(current, 'light')}
  <main>
${body}
  </main>
  <!-- ============ FOOTER ============ -->
  ${footer()}

  <script src="assets/site.min.js?v=${V}" defer></script>
</body>
</html>
`;
}

/* ---------- a listing page ---------- */
/* The heading over the write-up. buildListing() in dashboard/core.mjs writes it from the name: what
   comes before the first comma, then "in" and the area. On 20 of 64 live pages (2026-12-29) that
   read "3 in Kilimani.", from "3, 4 & 5 beds for sale in Kilimani", or "Loftel Ruaka in Ruaka."
   So a heading has a word in it, and says where only once. */
export function overviewHeading(l) {
  const worded = (t) => /\p{L}{2}/u.test(t || '');
  const [first, where = ''] = l.headline;
  const said = worded(first) ? first : worded(l.name) ? l.name : `About this ${askWord(l)}`;
  if (/^in /.test(where) && said.toLowerCase().includes(locLabel(l).toLowerCase())) return phraseHeading(said, locLabel(l));
  return `${esc(said)}${where ? ` <strong>${esc(where)}</strong>` : ''}`;
}

export function listingPage(l) {
  const dev = isDev(l);
  const wa = waListing(l, `Hello, I'm interested in ${called(l)}.`);
  // the price is not repeated here: it is in the strip just above and on the card alongside
  const facts = (dev ? [
    ['Location', l.address],
    ['Completion', l.construction ? `${l.construction.completion} · ${l.construction.percent}% built` : l.completion],
    ['Payment plan', l.payment && l.payment.map(([p]) => p).join(' · ')],
    ['Homes', l.units.map((u) => u.name).join(' · ')],
  ] : [
    ['Type', l.type],
    ['Location', l.address],
    // the dashboard writes "Sale" or "Rental" here, which the strip above has already said
    [l.purpose === 'rent' ? 'Lease' : 'Tenure', /^(sale|rental)$/i.test(l.tenure || '') ? '' : l.tenure],
    ['Plot', l.category === 'land' ? '' : l.plot],
    ['Availability', l.year],
    ['Furnishing', l.furnished],
    ['Reference', l.ref],
  ]).filter(([, v]) => String(v || '').trim());
  const list = dev ? l.amenities : l.features;
  const amen = list ? `
  <!-- ============ ${dev ? 'AMENITIES' : 'FEATURES'} ============ -->
  <section id="amenities" class="${dev ? 'bg-paper' : 'bg-limestone'}">
    <div class="mx-auto max-w-[1280px] px-6 py-20 lg:px-10 lg:py-24">
      <header class="res-head" data-reveal>
        <p class="wel-eyebrow">${dev ? 'Shared spaces' : 'Features'}</p>
        <h2 class="wel-title">${dev ? 'What the development <span>has</span>' : `What the ${ctaWord(l)} <span>offers</span>`}</h2>
      </header>
      <ul class="amen-grid" role="list">
        ${list.map((x, k) => `<li class="amen-item" data-reveal style="--reveal-delay:${(k % 3) * 60}ms">${ICON.check}<span>${esc(x)}</span></li>`).join('\n        ')}
      </ul>
    </div>
  </section>` : '';
  const pay = dev && l.payment ? `
  <!-- ============ PAYMENT PLAN ============ -->
  <section id="payment" class="bg-limestone">
    <div class="mx-auto max-w-[1280px] px-6 py-20 lg:px-10 lg:py-24">
      <div data-reveal>
        <p class="wel-eyebrow">Payment plan</p>
        <h2 class="wel-title">${l.payment.length > 2 ? `Pay as it rises, <span>in ${numWord(l.payment.length).toLowerCase()} stages</span>` : `<span>${l.payment[0][0]} down,</span> the balance ${esc(l.payment[1][2])}`}</h2>
      </div>
      <ol class="pay-steps pay-steps--light" style="--steps:${l.payment.length}" data-reveal>
        ${l.payment.map(([p, w, when]) => `<li class="pay-step"><p class="pay-pct">${p}</p><p class="pay-label">${esc(w)}</p><p class="pay-when">${esc(when)}</p></li>`).join('\n        ')}
      </ol>
      ${l.paymentNote ? `<p class="pay-note" data-reveal>${esc(l.paymentNote)}</p>` : ''}
    </div>
  </section>` : '';
  const near = l.nearby ? `
  <!-- ============ LOCATION ============ -->
  <section id="nearby" class="${dev ? 'bg-paper' : 'bg-paper'}">
    <div class="mx-auto max-w-[1280px] px-6 py-20 lg:px-10 lg:py-24">
      <header class="res-head" data-reveal>
        <p class="wel-eyebrow">Location &middot; ${esc(locLabel(l))}</p>
        <h2 class="wel-title">Close <span>by</span></h2>
        <p class="wel-lead">${esc(LOCATIONS[l.location].blurb)}</p>
      </header>
      <ul class="near-list" role="list">
        ${l.nearby.map((n, k) => `<li class="near-item" data-reveal style="--reveal-delay:${(k % 2) * 60}ms">${ICON.pin}<span>${esc(n)}</span></li>`).join('\n        ')}
      </ul>
    </div>
  </section>` : '';
  const others = LISTINGS.filter((x) => x.slug !== l.slug && (x.kind === l.kind || x.location === l.location)).slice(0, 3);
  const phrase = headingOf(l);
  const photos = mosaic(l);
  const related = searchesOf(l);

  const body = `
  <!-- ============ LISTING HEAD: the heading, then every photograph ============ -->
  <section class="lhero" aria-labelledby="listing-title">
    <div class="lhero-inner">
      ${crumbNav(listingTrail(l))}
      <div class="lhero-head">
        <div>
          <p class="lhero-status"><i aria-hidden="true"></i>${esc(l.status)}${isNamed(l) ? ` <span>${esc(l.name)}</span>` : ''}</p>
          <h1 class="lhero-title" id="listing-title">${phraseHeading(phrase, locLabel(l))}</h1>
          <p class="lhero-loc">${ICON.pin}${esc(l.address)}</p>
        </div>
        <p class="lhero-price"><span>${dev ? 'Prices' : l.purpose === 'rent' ? 'Rent' : 'Price'}</span>${esc(l.price.label)}</p>
      </div>
    </div>
  </section>

  <!-- ============ THE LISTING, WITH THE ENQUIRY CARD BESIDE IT ============ -->
  <section class="ldetail" aria-label="About this ${askWord(l)}">
    <div class="ldetail-inner">
      <div class="ldetail-media">
        ${photos.html}
        <div class="sheet">
          <div class="sheet-figures">
            ${spec(bandCells(l), { variant: 'dark', lead: leadText(l) })}
            <div class="sheet-actions">
              <a href="contact.html?intent=viewing&amp;listing=${l.slug}#enquire" class="btn-gold" data-enquire-open data-mode="viewing" data-development="${esc(l.name)}">${ICON.calendar}Book a ${dev ? 'site visit' : 'viewing'}</a>
              <a href="${wa}" target="_blank" rel="noopener" class="btn-ghost sheet-wa">${ICON.chat}WhatsApp</a>
            </div>
          </div>
          <dl class="sheet-facts">
            ${facts.map(([k, v]) => `<div${String(v).length > 60 ? ' class="is-wide"' : ''}><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('\n            ')}
          </dl>
        </div>
      </div>
      <aside class="ldetail-ask">
        ${askCard(l)}
      </aside>
      <div class="ldetail-text" data-reveal>
        <p class="wel-eyebrow">${esc(locLabel(l))} &middot; ${esc(l.status)}</p>
        <h2 class="wel-title">${overviewHeading(l)}</h2>
        <div class="wel-rule" aria-hidden="true"></div>
        ${writeUp(linesOf(l)).join('\n        ')}
        <div class="hl-tags">${(l.highlights || l.features.slice(0, 3)).map((h) => `<span class="hl-tag">${esc(h)}</span>`).join('')}</div>
      </div>
    </div>
  </section>

${unitTypes(l)}
${dev ? `
  <!-- ============ AVAILABILITY ============ -->
  <section id="homes" class="bg-paper">
    <div class="mx-auto max-w-[1280px] px-6 py-20 lg:px-10 lg:py-24">
      <header class="res-head" data-reveal>
        <p class="wel-eyebrow">${unitSum(l.units, 'available') != null ? 'Availability' : 'The homes'}</p>
        <h2 class="wel-title">${numWord(l.units.length)} home ${l.units.length === 1 ? 'type' : 'types'}${unitSum(l.units, 'available') != null ? `, <span>${unitSum(l.units, 'available')} available</span>` : `<span>, side by side</span>`}</h2>
        <p class="wel-lead">${unitSum(l.units, 'available') != null ? 'Availability is updated as units are reserved. Prices are the current list prices; ask for the price list for a specific floor.' : 'Prices are the developer\u2019s current list prices. Ask us what is still available on the floor you want.'}</p>
      </header>
      <div class="res-rows">
        ${l.units.map((u, k) => unitRow(l, u, k)).join('\n        ')}
      </div>
    </div>
  </section>` : ''}
${dev ? plansSection(l) + (l.construction ? constructionSection(l) : '') : ''}${amen}${pay}${near}
  <!-- ============ FAQ ============ -->
  <section id="faq" class="bg-limestone">
    <div class="mx-auto max-w-[1280px] px-6 py-20 lg:px-10 lg:py-24">
      <div class="faq-wrap">
        <div class="faq-aside" data-reveal>
          <p class="wel-eyebrow">Good to know</p>
          <h2 class="wel-title">Before you <span>${dev ? 'reserve' : l.purpose === 'rent' ? 'move in' : 'buy'}</span></h2>
          <div class="faq-help">
            <h3>Still have a question?</h3>
            <p>Send it on WhatsApp with the reference ${esc(l.ref)}, or call ${BRAND.phone}.</p>
            <a href="${wa}" target="_blank" rel="noopener">Message us ${ICON.arrow}</a>
          </div>
        </div>
        <div class="faq-list" data-faq>
          ${faq(l)}
        </div>
      </div>
    </div>
  </section>

  <!-- ============ MORE ============ -->
  <section class="border-t border-line bg-paper">
    <div class="mx-auto max-w-[1280px] px-6 py-20 lg:px-10 lg:py-24">
      <div class="more-head" data-reveal>
        <div>
          <p class="wel-eyebrow">Keep looking</p>
          <h2 class="wel-title">You may <span>also like</span></h2>
        </div>
        <a href="${dev ? 'developments.html' : 'properties.html'}" class="rule-link inline-flex items-center gap-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-forest">All ${dev ? 'developments' : 'properties'} <span class="arrow" aria-hidden="true">&#10230;</span></a>
      </div>
      <div class="dev-grid mt-12">
        ${others.map((x, k) => propCard(x, k)).join('\n        ')}
      </div>
      ${related.length ? `<div class="more-searches" data-reveal>
        <h3>Search for more like this</h3>
        <ul class="search-chips" role="list">
          ${related.map((x) => `<li><a href="${x.file}" class="search-chip"><span>${esc(cap(x.phrase))}</span><span class="search-chip-n" aria-label="${plural(x.items.length, 'listing')}">${x.items.length}</span></a></li>`).join('\n          ')}
        </ul>
      </div>` : ''}
      <p class="ref-note">${ICON.info}<span>${esc(BRAND.disclaimer)} Reference ${esc(l.ref)}.</span></p>
    </div>
  </section>

  ${leadForm({
    opening: `I was looking at ${called(l)} and I'd like to see what else you have.`,
    heading: 'Not the <strong>right one</strong>?',
    lead: 'Tell us what you are after and we will come back with what fits, including anything that is not on the site yet.',
  })}
`;
  return pageShell({
    title: listingTitle(l),
    description: `${phrase}, ${l.price.label.replace(/^From /, 'from ')}. ${summaryOf(l)}`,
    preload: `<link rel="preload" as="image" fetchpriority="high" imagesizes="${LEAD_SIZES}" imagesrcset="${srcset(photos.lead)}" />`,
    body,
    current: dev ? 'developments' : 'properties',
    path: `listing-${l.slug}.html`, image: coverOf(l), type: 'article', ld: listingLd(l),
  });
}

/* ---------- privacy and cookies (2026-12-31) ----------
   Google's Analytics terms (section 7) ask for this page, and so does section 29 of Kenya's Data
   Protection Act. It says what the code does and nothing more, so when the code changes it has to
   change too: the forms (openWhatsApp in site.js), the visit count (dashboard/stats.mjs) and, only
   once BRAND.tagManager is set, Google Analytics (the block at the top of site.js). */
const PRIVACY_UPDATED = '31 December 2026';
export function privacyPage() {
  const out = (href, text) => `<a href="${href}" target="_blank" rel="noopener">${text}</a>`;
  const reach = `<a href="tel:${BRAND.phoneTel}">${BRAND.phone}</a> or <a href="mailto:${BRAND.email}">${BRAND.email}</a>`;
  const parts = [
    ['When you send an enquiry', `
          <p>The forms on this website do not save what you type. Pressing the button opens WhatsApp with your message written out, and it reaches us only when you press send there.</p>
          <p>We use what you send, such as your name, phone number and question, to answer you and arrange viewings. Leave out anything you would rather not share. WhatsApp is run by Meta and has ${out('https://www.whatsapp.com/legal/privacy-policy', 'its own privacy policy')}.</p>`],
    ['How we count visits', `
          <p>We keep a daily count of the people who visit each page. It uses no cookies. So that nobody is counted twice in a day, your internet address and browser type are turned into a code that is different every day. We keep the code, not the address.</p>`],
    BRAND.tagManager && ['Google Analytics, only if you allow it', `
          <p>If you choose Allow, Google Analytics puts cookies in your browser, named _ga or starting with _ga_, which last up to two years. They tell us which pages are viewed, how people found the website, what kind of device they use, roughly where they are, and when someone taps to call, email or message us about a listing. They never include what you type into a form.</p>
          <p>Google handles this information for us, on servers that may be outside Kenya, and explains ${out('https://policies.google.com/technologies/partner-sites', 'how it uses information from websites like this one')}. Its advertising features are switched off here. If you choose No thanks, nothing from Google is loaded.</p>
          <div class="privacy-choice" data-analytics-panel hidden>
            <p data-analytics-state role="status"></p>
            <div class="consent-actions">
              <button type="button" class="consent-btn" data-analytics="no">No thanks</button>
              <button type="button" class="consent-btn" data-analytics="yes">Allow</button>
            </div>
          </div>`],
    ['Who else is involved', `
          <p>Vercel and Cloudflare deliver this website and its photographs. Like any company that hosts a website, they see your internet address in order to send you the page.</p>`],
    ['Your rights', `
          <p>Under Kenya's Data Protection Act, 2019, you can ask what we hold about you, see it, object to how we use it, and have anything wrong or misleading corrected or deleted. Contact us on ${reach}.</p>
          <p>If you are not satisfied with our answer, you can complain to the ${out('https://www.odpc.go.ke/', 'Office of the Data Protection Commissioner')}.</p>`],
  ].filter(Boolean);
  const trail = [['Home', 'index.html'], ['Privacy and cookies', 'privacy.html']];
  return pageShell({
    title: `Privacy and Cookies | ${BRAND.name}`,
    description: `What the ${BRAND.name} website collects about you, what it does not, and how to change your mind.`,
    body: `
  <section class="privacy" aria-labelledby="privacy-title">
    <div class="privacy-inner">
      ${crumbNav(trail)}
      <h1 class="shero-title" id="privacy-title">Privacy and <strong>cookies</strong></h1>
      <p class="privacy-lead">What this website collects about you, what it does not, and how to change your mind. It is run by ${esc(BRAND.name)}, ${BRAND.office.map(esc).join(', ')}.</p>
      ${parts.map(([h, html]) => `<div class="privacy-row">
        <h2>${h}</h2>
        <div class="privacy-text">${html}
        </div>
      </div>`).join('\n      ')}
      <p class="privacy-date">Last updated ${PRIVACY_UPDATED}</p>
    </div>
  </section>
`,
    current: '', path: 'privacy.html', image: 'cove-aerial', type: 'website', ld: [crumbs(trail)],
  });
}

/* ---------- homepage stats (counted from the data) ---------- */
/* The areas the firm covers. An area with listings is a link into the filtered properties page
   and carries its count; one without is plain text. The counts come from LISTINGS, so the band
   cannot claim stock that is not there, and nothing has to be kept in step by hand. */
function areas() {
  const byLabel = Object.fromEntries(Object.entries(LOCATIONS).map(([k, v]) => [v.label.toLowerCase(), k]));
  const items = AREAS.map((label) => {
    const key = byLabel[label.toLowerCase()];
    const n = key ? LISTINGS.filter((l) => l.location === key).length : 0;
    return n
      ? `<a class="area area--live" href="properties.html?location=${key}">${esc(label)}<span class="area-n">${n}</span></a>`
      : `<span class="area">${esc(label)}</span>`;
  });
  return `        <ul class="area-list">
          ${items.map((x) => `<li>${x}</li>`).join('\n          ')}
        </ul>`;
}

function stats() {
  const layoutsN = SHOWCASE.reduce((n, l) => n + (l.units || []).length, 0);
  const prices = LISTINGS.filter((l) => l.purpose === 'sale' && l.category === 'residential').map((l) => parseFloat(l.price.num));
  const cheapest = LISTINGS.find((l) => l.purpose === 'sale' && l.category === 'residential' && parseFloat(l.price.num) === Math.min(...prices));
  const card = (href, label, num, cap, icon, i, feature = false) => `<a href="${href}" class="stat-card${feature ? ' stat-card--feature' : ''}" data-reveal${i ? ` style="--reveal-delay:${i * 90}ms"` : ''}>
          <div class="stat-card-top">
            <span class="stat-label">${label}</span>
            <span class="stat-ico">${icon}</span>
          </div>
          <p class="stat-num">${num}</p>
          <p class="stat-cap">${cap}</p>
        </a>`;
  return [
    // Counts every card the properties page shows (properties + developments), so this figure
    // and that page's own "Showing all N listings" can never disagree — the client caught them
    // saying 6 and 10 on 2026-12-05.
    card('properties.html', 'Listings', LISTINGS.length, 'Homes, land and offices for sale and to let', ICON.home, 0),
    card('developments.html', 'Developments', SHOWCASE.length, `${layoutsN} home ${layoutsN === 1 ? 'type' : 'types'} to choose from`, ICON.crane, 1),
    card(`listing-${cheapest.slug}.html`, 'Homes from', `<small>${BRAND.currency}</small>${cheapest.price.num}${cheapest.price.unit}`, esc(`${cheapest.name}, ${locLabel(cheapest)}`), ICON.tag, 2),
    // Counts the "Where we work" band it links to (AREAS), so the figure and the list it opens can
    // never disagree. It used to count LOCATIONS and point at a contact.html#areas that does not exist.
    card('#areas', 'Areas', AREAS.length, 'Across Nairobi and its satellite towns, with one number to call', ICON.pin, 3, true),
  ].join('\n\n        ');
}

/* ---------- track record + testimonials ----------
   The figure is the client's own claim (BRAND.track), the quotes are real ones only
   (TESTIMONIALS, empty until they supply them). With neither, nothing renders. */
/* The agent card in the "Speak to us" band. Renders nothing while AGENT is null — the firm
   names no staff on any channel they publish, so a card with a stand-in face or an invented
   title would be the one thing on this site that is not theirs. Fill AGENT in site-data.mjs
   and the card appears; see the note there for what it needs. */
function agentCard() {
  const a = AGENT;
  if (!a) return '';

  /* Waiting: a framed space where the photograph will sit, so the client can see the shape of
     the card before he sends one. A face or a title invented to fill it would be the one thing
     on this site that is not his. Same idiom as a quote-card that is still waiting. */
  if (!a.name || !a.photo) {
    return `<figure class="agent is-waiting" data-reveal style="--reveal-delay:200ms">
          <div class="agent-slot" aria-hidden="true">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8.5" r="3.6"/><path d="M4.8 19.5a7.2 7.2 0 0 1 14.4 0"/></svg>
          </div>
          <figcaption class="agent-body">
            <p class="agent-slot-title">Your photograph goes here</p>
            <p class="agent-slot-note">Send a portrait with your name and title and this becomes your card, beside the number buyers already call.</p>
            <div class="agent-actions">
              <a class="agent-wa" href="${WA_GENERAL}">${ICON.chat}WhatsApp</a>
              <a class="agent-tel" href="tel:${esc(BRAND.phone.replace(/\s/g, ''))}">${esc(BRAND.phone)}</a>
            </div>
          </figcaption>
        </figure>`;
  }

  if (!MANIFEST[a.photo]) {
    console.warn(`AGENT.photo "${a.photo}" is not in a manifest — add it to JOBS in optimize-images.mjs (portrait shape) and run it, or upload it in the dashboard. The agent card is skipped.`);
    return '';
  }
  const im = img(null, a.photo);
  const wa = (a.whatsapp || BRAND.whatsapp || '').replace(/\D/g, '');
  const tel = a.phone || BRAND.phone;
  return `<figure class="agent" data-reveal style="--reveal-delay:200ms">
          <img class="agent-img" src="${src(im, 640)}" srcset="${srcset(im)}" sizes="(min-width:1024px) 320px, 60vw" width="${im.w}" height="${im.h}" alt="${esc(a.alt || `${a.name}, ${a.title || BRAND.name}`)}" loading="lazy" decoding="async" />
          <figcaption class="agent-body">
            <p class="agent-name">${esc(a.name)}</p>
            ${a.title ? `<p class="agent-title">${esc(a.title)}</p>` : ''}
            ${a.bio ? `<p class="agent-bio">${esc(a.bio)}</p>` : ''}
            <div class="agent-actions">
              <a class="agent-wa" href="https://wa.me/${wa}">${ICON.chat}WhatsApp</a>
              <a class="agent-tel" href="tel:${esc(tel.replace(/\s/g, ''))}">${esc(tel)}</a>
            </div>
          </figcaption>
        </figure>`;
}

function trust() {
  const t = BRAND.track;
  const entries = (TESTIMONIALS || []).filter((q) => q && ((q.quote && q.name) || q.placeholder));
  const quotes = entries.filter((q) => q.quote && q.name);
  const waiting = entries.filter((q) => !(q.quote && q.name));
  if (!t && !entries.length) return '';

  const record = t ? `<div class="record" data-reveal>
          <p class="record-num">${esc(String(t.deals))}</p>
          <div class="record-body">
            <p class="record-label">${esc(t.label)}</p>
            ${t.note ? `<p class="record-note">${esc(t.note)}</p>` : ''}
          </div>
        </div>` : '';

  /* A real quote renders as a quote. One still waiting renders as the slot it will fill —
     never as words put in the mouth of a person who does not exist. */
  const card = (q, i) => q.quote && q.name
    ? `<figure class="quote-card" data-reveal${i ? ` style="--reveal-delay:${i * 90}ms"` : ''}>
          <blockquote class="quote-text">${esc(q.quote)}</blockquote>
          <figcaption class="quote-by">
            <span class="quote-name">${esc(q.name)}</span>
            ${q.role ? `<span class="quote-role">${esc(q.role)}</span>` : ''}
          </figcaption>
        </figure>`
    : `<figure class="quote-card is-waiting" data-reveal${i ? ` style="--reveal-delay:${i * 90}ms"` : ''}>
          <span class="quote-mark" aria-hidden="true">&ldquo;</span>
          <p class="quote-slot">Your client&rsquo;s own words go here.</p>
          <figcaption class="quote-by">
            <span class="quote-role">${esc(q.context || 'A client of yours')}</span>
          </figcaption>
        </figure>`;

  const said = entries.length ? `${waiting.length ? `<p class="quote-note" data-reveal>Send us three clients who would say a line about working with you, and their words replace these.</p>` : ''}
      <div class="quote-grid${entries.length === 4 ? ' quote-grid--pairs' : ''}">
        ${entries.map(card).join('\n        ')}
      </div>` : '';

  return `<section class="bg-limestone" aria-labelledby="record-heading">
    <div class="mx-auto max-w-[1280px] px-6 py-20 lg:px-10 lg:py-24">
      <div class="record-head" data-reveal>
        <h2 id="record-heading" class="record-title">Hand-overs, <span>not just listings</span></h2>
        <p class="record-lead">${esc(BRAND.name)} has been placing buyers and tenants in Nairobi property since the firm opened.</p>
      </div>
      ${record}
      ${said}
    </div>
  </section>`;
}

/* ---------- options for the search forms ---------- */
/* The search filters offer only areas that have a listing — an area with none can only ever
   return "Showing 0", and LOCATIONS now holds every area the dashboard can file a listing under
   (21 on 2026-12-21), most of them empty. The enquiry form passes all: true, because "I want
   Runda" is a fair thing to ask for even when nothing there is listed yet. A region with no
   options is left out rather than printed as an empty group. */
const locationOptions = ({ all = false } = {}) => Object.entries(REGIONS).map(([rk, rl]) => {
  const opts = Object.entries(LOCATIONS).filter(([k, a]) => a.region === rk && (all || count(k)));
  return opts.length ? `<optgroup label="${esc(rl)}">${opts.map(([k, a]) => `<option value="${k}">${esc(a.label)}</option>`).join('')}</optgroup>` : '';
}).filter(Boolean).join('\n                  ');
const budgetOptions = (indent = '                  ') => BUDGETS.map((b) => `<option value="${b.value}">${esc(b.label)}</option>`).join('\n' + indent);

/* ---------- the inline enquiry form ----------
   For a buyer who has not found it yet: under the grid on properties.html, and at the foot of
   every listing page (it stood in the middle of those until 2026-12-29, when askCard() above
   became the form for the listing itself). It is generated rather than written into the pages
   because its location and budget lists are the same ones the search filters use — written by
   hand in two places they would drift apart within a week. `opening` is the sentence the message
   starts with; without one it is site.js's "I'm looking for a property."

   It hands off to WhatsApp like every other form here. Nothing is stored: there is no server
   and no database, so there is no lead list. That is the line between this site and the paid
   dashboard, and the form says so rather than implying a message has been filed somewhere. */
function leadForm({ opening = '', heading, lead } = {}) {
  return `<section class="lead" aria-labelledby="lead-heading">
        <div class="lead-inner">
          <div class="lead-copy">
            <p class="lead-eyebrow">Tell us what you are looking for</p>
            <h2 class="lead-title font-display" id="lead-heading">${heading}</h2>
            <p class="lead-sub">${lead}</p>
            <p class="lead-note">WhatsApp opens with your message written out. Nothing is sent until you press send there.</p>
          </div>
          <form class="lead-form" data-lead-form${opening ? ` data-lead-opening="${esc(opening)}"` : ''} novalidate>
            <label class="lead-field">
              <span>Preferred location</span>
              <select name="location">
                <option value="">Anywhere</option>
                ${locationOptions({ all: true })}
              </select>
            </label>
            <label class="lead-field">
              <span>Bedrooms</span>
              <select name="beds">
                <option value="">Any</option>
                <option value="Studio">Studio</option>
                <option value="1 bedroom">1 bedroom</option>
                <option value="2 bedrooms">2 bedrooms</option>
                <option value="3 bedrooms">3 bedrooms</option>
                <option value="4+ bedrooms">4+ bedrooms</option>
              </select>
            </label>
            <label class="lead-field">
              <span>Budget</span>
              <select name="budget">
                <option value="">Not sure yet</option>
                ${budgetOptions('                ')}
              </select>
            </label>
            <label class="lead-field">
              <span>Paying by</span>
              <select name="payment">
                <option value="">Not decided</option>
                <option value="Cash">Cash</option>
                <option value="Mortgage">Mortgage</option>
                <option value="Instalments">Instalments</option>
              </select>
            </label>
            <label class="lead-field">
              <span>Your name</span>
              <input type="text" name="name" autocomplete="name" placeholder="Your name" />
            </label>
            <label class="lead-field">
              <span>Phone / WhatsApp</span>
              <input type="tel" name="phone" autocomplete="tel" inputmode="tel" placeholder="07XX XXX XXX" />
            </label>
            <button type="submit" class="lead-submit">${ICON.chat}Send on WhatsApp</button>
          </form>
        </div>
      </section>`;
}

/* ---------- the buyer's guide band (properties.html) ----------
   The client asked for a guide section of the kind VorsaGroup runs under their listings.
   Theirs quotes market-wide rental yields and appreciation rates; none of that is published
   by this firm, and putting a competitor's market statistics under Evolve Pearl's name would
   be a claim they cannot stand behind. So every figure below is COMPUTED FROM THEIR OWN
   STOCK — the price span, the areas, the layout count, the amenities, the payment terms they
   actually published — and it updates itself when the dashboard adds a listing. If you are
   asked to add yields, demand or growth figures here, get them from the client in writing
   first; they are claims about the market, not descriptions of a flat. */
/* The guide's amenity row. It was the plain union of every listing's `amenities` until Embassy
   Residence arrived with twenty of its own and took the row to 32 tags — a wall, and half of it
   ("Waiting area", "Staff canteen", "Property management office") is right on that building's
   own page and noise in a row that is meant to say what a buyer can expect across the stock.
   So: dedupe as before, then order by how many listings carry each one and cut at GUIDE_TAGS.
   Nothing is lost — every listing page still prints that building's full published list, and
   the note under the row says the row is a selection. */
const GUIDE_TAGS = 18;
const guideAmenities = () => {
  const all = [...new Set(LISTINGS.flatMap((l) => l.amenities || []))];
  // Their captions name the same thing more than one way ("CCTV" / "CCTV and security",
  // "Parking" / "Ample parking"). Keep the fuller phrase and drop anything contained in it.
  const kept = all.filter((a) => !all.some((b) => b !== a && b.toLowerCase().includes(a.toLowerCase())));
  const seen = new Set();
  const uniq = kept.filter((a) => {
    const k = a.toLowerCase().replace(/[^a-z ]/g, '').replace(/play ?(area|ground)/, 'play').replace(/s$/, '');
    return seen.has(k) ? false : (seen.add(k), true);
  });
  // Count a listing as carrying an amenity when its own caption contains the phrase, so
  // "CCTV" on one building counts towards the "CCTV and security" the row kept.
  const held = (a) => LISTINGS.filter((l) => (l.amenities || []).some(
    (b) => b.toLowerCase().includes(a.toLowerCase()) || a.toLowerCase().includes(b.toLowerCase()))).length;
  return uniq
    .map((a, i) => [a, held(a), i])
    .sort((x, y) => y[1] - x[1] || x[2] - y[2])
    .slice(0, GUIDE_TAGS)
    .map(([a]) => a);
};


export function marketGuide() {
  /* Sale prices only. A rental's figure is a monthly rent, and priceRange() hands it back in
     millions (90K a month => 0.09), so folding lettings into this span would open the
     paragraph with "from KES 0.09M". Lettings get their own sentence below. */
  const forSale = LISTINGS.filter((l) => l.purpose !== 'rent');
  const spans = forSale.map(priceRange);
  const low = Math.min(...spans.map(([a]) => a).filter((n) => n > 0));
  const high = Math.max(...spans.map(([, b]) => b));
  const lets = LISTINGS.filter((l) => l.purpose === 'rent');
  const layouts = DEVELOPMENTS.reduce((n, l) => n + (l.units || []).length, 0);
  const ready = LISTINGS.filter((l) => /ready/i.test(l.status || '')).length;
  const areas = Object.entries(LOCATIONS).filter(([k]) => count(k));
  const areaLinks = areas.map(([k, a]) => `<a href="properties.html?location=${k}">${esc(a.label)}</a>`);
  const areaLine = areaLinks.length > 1
    ? `${areaLinks.slice(0, -1).join(', ')} and ${areaLinks[areaLinks.length - 1]}`
    : areaLinks[0];
  const pay = DEVELOPMENTS.filter((l) => l.payment);
  const completing = DEVELOPMENTS.filter((l) => l.completion);
  return `<section class="guide" aria-labelledby="guide-title">
        <div class="guide-wrap">
          <div class="guide-head">
            <p class="guide-eyebrow">A buyer's guide</p>
            <h2 class="guide-title" id="guide-title">Buying an apartment <strong>in Nairobi</strong></h2>
          </div>
          <div class="guide-body">
            <p>Everything we have on the market today is an apartment. To buy, it runs from <strong>KES ${low}M</strong> to <strong>KES ${high}M</strong> &mdash; ${layouts} layouts across ${DEVELOPMENTS.length} developments, plus individually priced units that are finished and ready to move into. We are selling in ${areaLine}.${lets.length ? ` ${numWord(lets.length, 'no')} ${lets.length === 1 ? 'is' : 'are'} <strong>to let</strong>: ${lets.map((l) => `${given(l.beds) ? `${esc(l.beds)} bed${l.beds === '1' ? '' : 's'}` : article(l.type.toLowerCase())} in ${esc(locLabel(l))} at ${esc(l.price.label)}`).join(', ')}.` : ''}</p>
            <p>${completing.map((l) => `<strong>${esc(l.name)}</strong> in ${esc(locLabel(l))} completes in ${esc(l.completion)}`).join('; ')}. ${numWord(ready, 'no')} of our listings are <strong>ready to occupy</strong>, so you can view the actual flat rather than a floor plan. ${pay.length ? `Off plan, ${pay.map((l) => `${esc(l.name)} takes ${l.payment.map(([a, b, c], i) => `${i ? 'the ' : 'a '}${a} ${b.toLowerCase()} ${c}`).join(' and ')}`).join('; ')}.` : ''}</p>
            <p>What a one-bedroom costs against a three-bedroom, which units are still unsold, how a payment plan would work on your budget &mdash; those are quicker asked than read. Send us the area, the size and the figure you have in mind, and we will come back with what matches.</p>
            <ul class="guide-tags">
              ${guideAmenities().map((a) => `<li>${esc(a)}</li>`).join('\n              ')}
            </ul>
            <p class="guide-note">The list above is what comes up most often; each listing page carries that building&rsquo;s own. Figures are the ones published with each listing. Prices and availability change &mdash; confirm with us before you commit.</p>
          </div>
        </div>
      </section>`;
}

const typeOptions = () => TYPE_FILTERS.filter(([k]) => LISTINGS.some((l) => typeKey(l) === k)).map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('\n                  ');

const locationCards = () => Object.entries(LOCATIONS).filter(([k]) => count(k)).map(([key, a], i) =>
  `<a href="properties.html?location=${key}" class="area-card" data-reveal style="--reveal-delay:${(i % 4) * 70}ms">
          <p class="area-num">${count(key)}</p>
          <p class="area-name">${esc(a.label)}</p>
          <p class="area-blurb">${esc(a.blurb)}</p>
          <span class="area-go">${a.city} &middot; view ${count(key) === 1 ? 'listing' : 'listings'} <span class="arrow" aria-hidden="true">&#10230;</span></span>
        </a>`).join('\n        ');

/* ---------- write everything ---------- */
const inject = (file, name, html) => {
  const s = readFileSync(file, 'utf8');
  const re = new RegExp(`(<!-- GEN:${name} -->)[\\s\\S]*?(<!-- /GEN:${name} -->)`, 'g');
  if (!re.test(s)) throw new Error(`${file}: no <!-- GEN:${name} --> marker`);
  writeFileSync(file, s.replace(re, (m, a, b) => `${a}${html}${b}`));
};
// inline blocks (brand name, phone, email) may appear many times and stay on one line
const injectInline = (file, name, text) => {
  const s = readFileSync(file, 'utf8');
  const re = new RegExp(`(<!-- GEN:${name} -->)[\\s\\S]*?(<!-- /GEN:${name} -->)`, 'g');
  writeFileSync(file, s.replace(re, (m, a, b) => `${a}${text}${b}`));
};
// every contact link on a hand-written page follows BRAND
const syncContacts = (file) => {
  const s = readFileSync(file, 'utf8')
    .replace(/https:\/\/wa\.me\/\d+/g, `https://wa.me/${BRAND.whatsapp}`)
    .replace(/tel:\+\d+/g, `tel:${BRAND.phoneTel}`)
    .replace(/mailto:[^"?]+/g, `mailto:${BRAND.email}`);
  writeFileSync(file, s);
};

if (process.argv[1] && process.argv[1].endsWith('build-pages.mjs')) {
  const want = new Set(LISTINGS.map((l) => `listing-${l.slug}.html`));
  for (const f of readdirSync('.')) {
    if (/^(listing|agent)-.*\.html$/.test(f) && !want.has(f)) { unlinkSync(f); console.log('removed', f); }
  }
  for (const l of LISTINGS) writeFileSync(`listing-${l.slug}.html`, withAvif(listingPage(l)));
  console.log(`wrote ${LISTINGS.length} listing pages`);
  // search pages: written while enough listings answer them, deleted the day they do not
  const wantSearch = new Set(LIVE_SEARCHES.map((x) => x.file));
  for (const f of readdirSync('.')) {
    if (SEARCH_FILE_RE.test(f) && !wantSearch.has(f) && !want.has(f)) { unlinkSync(f); console.log('removed', f); }
  }
  for (const x of LIVE_SEARCHES) writeFileSync(x.file, withAvif(searchPage(x)));
  console.log(`wrote ${LIVE_SEARCHES.length} search pages; not written (too few listings): ${SEARCHES.filter((x) => !x.live).map((x) => `${x.file} (${x.items.length})`).join(', ')}`);

  writeFileSync('privacy.html', withAvif(privacyPage()));

  const hero = LISTINGS.find((l) => l.images.hero) || DEVELOPMENTS[0];
  const pageKey = { 'index.html': 'home', 'properties.html': 'properties', 'developments.html': 'developments', 'contact.html': 'contact' };
  for (const [file, key] of Object.entries(pageKey)) {
    inject(file, 'head', '\n  ' + headMeta(PAGES[file].title, PAGES[file].description, { path: file, image: PAGES[file].image, ld: PAGE_LD[file]() }) + '\n  ');
    inject(file, 'header', '\n' + header(key, key === 'home' ? 'hero-light' : 'light') + '\n');
    inject(file, 'footer', '\n' + footer() + '\n');
    injectInline(file, 'brand-name', esc(BRAND.name));
    injectInline(file, 'phone', BRAND.phone);
    injectInline(file, 'email', BRAND.email);
    syncContacts(file);
  }
  inject('index.html', 'hero-caption', `\n          <p class="text-[11px] font-semibold uppercase tracking-[0.22em] text-sage">Featured development</p>
          <p class="mt-2 font-display text-[19px] font-bold tracking-[-0.02em] text-forest sm:text-[22px]">${esc(hero.name)} <span class="font-light text-sage">&middot; ${esc(locLabel(hero))}</span></p>\n        `);
  inject('index.html', 'hero-spec', '\n' + spec(bandCells(hero), { variant: 'light' }) + '\n');
  inject('index.html', 'hero-link', `\n        <a href="listing-${hero.slug}.html" class="rule-link inline-flex items-center gap-3 text-[12px] font-semibold uppercase tracking-[0.16em] text-forest">View the development <span class="arrow" aria-hidden="true">&#10230;</span></a>\n        `);
  inject('index.html', 'proj-cards', '\n' + DEVELOPMENTS.filter((l) => l.featured).map(projCard).join('\n\n          ') + '\n');
  inject('index.html', 'prop-cards', '\n' + PROPERTIES.filter((l) => l.featured).slice(0, 6).map((l, k) => propCard(l, k)).join('\n\n        ') + '\n');
  inject('index.html', 'stats', '\n' + stats() + '\n');
  inject('index.html', 'areas', '\n' + areas() + '\n');
  inject('index.html', 'trust', '\n' + trust() + '\n');
  inject('index.html', 'agent', '\n        ' + agentCard() + '\n        ');

  /* The Cloudflare dashboard cannot import site-data.mjs — it is JavaScript in this repo, and
     the Worker runs elsewhere. So the build publishes the listings it just rendered as JSON for
     the Worker to read. Same data that is already on the pages, and always in step with what is
     actually deployed, which an environment variable copied at deploy time would not be. */
  writeFileSync('listings.json', JSON.stringify(LISTINGS, null, 0) + '\n');
  inject('properties.html', 'search-locations', '\n                  ' + locationOptions() + '\n                  ');
  inject('properties.html', 'search-types', '\n                  ' + typeOptions() + '\n                  ');
  inject('properties.html', 'search-budgets', '\n                  ' + budgetOptions() + '\n                  ');
  // the homepage search band feeds properties.html, so it carries the same three option lists
  inject('index.html', 'home-search-locations', '\n              ' + locationOptions().replace(/\n {18}/g, '\n              ') + '\n              ');
  inject('index.html', 'home-search-types', '\n              ' + typeOptions().replace(/\n {18}/g, '\n              ') + '\n              ');
  inject('index.html', 'home-search-budgets', '\n              ' + budgetOptions('              ') + '\n              ');
  // newest first, whatever its kind: a development created today no longer sorts behind every flat
  inject('properties.html', 'dev-cards', '\n' + LISTINGS.map((l, k) => propCard(l, k)).join('\n\n        ') + '\n');
  injectInline('properties.html', 'listing-count', String(LISTINGS.length));
  inject('properties.html', 'lead-form', '\n      ' + leadForm({
    heading: 'Find your <strong>ideal home</strong>',
    lead: 'Not seeing it? Tell us the area, the size and the budget, and we will send what matches.',
  }) + '\n      ');
  inject('properties.html', 'guide', '\n      ' + marketGuide() + '\n      ');
  inject('properties.html', 'searches', '\n      ' + searchesBand() + '\n      ');
  inject('developments.html', 'dev-showcase', '\n' + SHOWCASE.map(devShowcase).join('\n\n        ') + '\n');
  inject('contact.html', 'listing-options', '\n                  ' + LISTINGS.map((l) => `<option value="${l.slug}">${esc(l.name)} (${esc(locLabel(l))})</option>`).join('\n                  ') + '\n                  ');
  inject('contact.html', 'location-cards', '\n' + locationCards() + '\n');
  inject('contact.html', 'budget-options', '\n                  ' + budgetOptions('                  ') + '\n                  ');
  inject('contact.html', 'hours', BRAND.hours.map(esc).join('<br />'));
  inject('contact.html', 'office', BRAND.office.map(esc).join('<br />'));
  inject('contact.html', 'social', '\n            ' + socialLinks('inline-flex h-11 w-11 items-center justify-center rounded-xl border border-line text-sage transition-[transform,color,background-color,border-color] duration-300 hover:-translate-y-0.5 hover:border-goldtext hover:bg-goldtext/10 hover:text-goldtext active:translate-y-0') + '\n            ');
  for (const file of Object.keys(pageKey)) writeFileSync(file, withAvif(readFileSync(file, 'utf8')));
  console.log('injected head, header, footer, cards, search options, stats and contact details into the five hand-written pages');

  // sitemap.xml + robots.txt, from BRAND.siteUrl
  const today = new Date().toISOString().slice(0, 10);
  const urls = [
    ['index.html', '1.0', 'weekly'], ['properties.html', '0.9', 'daily'], ['developments.html', '0.9', 'weekly'],
    ['contact.html', '0.6', 'monthly'],
    ...LIVE_SEARCHES.map((x) => [x.file, '0.8', 'weekly']),
    ...LISTINGS.map((l) => [`listing-${l.slug}.html`, '0.8', 'weekly']),
    ['privacy.html', '0.2', 'yearly'],
  ];
  writeFileSync('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.map(([p, pr, cf]) => `  <url><loc>${abs(p)}</loc><lastmod>${today}</lastmod><changefreq>${cf}</changefreq><priority>${pr}</priority></url>`).join('\n')}
</urlset>
`);
  writeFileSync('robots.txt', BRAND.noindex
    ? `# Pitch demo. Not the official site of ${BRAND.name}. Not for indexing.\nUser-agent: *\nDisallow: /\n`
    : `User-agent: *\nAllow: /\nDisallow: /scripts/\n\nSitemap: ${abs('sitemap.xml')}\n`);
  console.log(`wrote sitemap.xml (${urls.length} URLs) and robots.txt`);
}
