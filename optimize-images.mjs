// Image pipeline: crops each source photo to the shapes the site uses and writes responsive WebP
// variants (plus AVIF for the homepage hero), then a manifest the page generator reads for sizes.
//
// Sources: brand_assets/stock-source/ivy-*.jpg — Evolve Pearl Estates' own photographs of the
// LuckInn Ivy Residence apartments, taken from their Facebook page. The other files in that
// folder are the licensed Unsplash photographs the universal demo ships with (ids in
// stock-source/sources.tsv); nothing in JOBS below references them any more.
// To add the client's next listing, drop its photos in that folder and add them to JOBS, then:
//   node optimize-images.mjs && node scripts/build-pages.mjs
//
// Shapes:  cover 3:2 (cards, listing heroes; each also writes a 1200×630 -og.jpg share card) · gallery 1080:920 (galleries) · portrait 4:5 (tall
// cards and editorial images) · hero 1920:866 (homepage). `fx`/`fy` place the crop (0–1 across the
// source), `zoom` < 1 crops tighter. Every crop is checked on a contact sheet for signage or text.
import sharp from 'sharp';
import { mkdirSync, statSync, writeFileSync, readdirSync, unlinkSync } from 'node:fs';

const SRC = 'brand_assets/stock-source';
const OUT = 'brand_assets/optimized';
mkdirSync(OUT, { recursive: true });

const WEBP = { quality: 78, effort: 5 };
const AVIF = { quality: 52, effort: 5 };

const SHAPES = {
  cover: { ratio: 3 / 2, widths: [640, 1080, 1600], avif: true },
  gallery: { ratio: 1080 / 920, widths: [640, 1080], avif: true },
  portrait: { ratio: 4 / 5, widths: [480, 800], avif: true },
  hero: { ratio: 1920 / 866, widths: [768, 1152, 1536, 1920], avif: true },
  // The homepage hero. Square, because the sources are square: it hands the browser every
  // pixel the client's photograph has, and the hero's own column crops it with object-fit.
  // Encoded richer than the rest — it is the first thing anyone sees, and the one image on
  // the site that is asked to hold up at full size.
  square: { ratio: 1, widths: [540, 760, 1000, 1280, 1440, 1700], avif: true, q: { webp: 88, avif: 62 } },
};

// [source, shape, { fx, fy, zoom }]  →  output slug: source (cover), source-g, source-p, source-hero
const C = (src, o = {}) => [src, 'cover', o];
const G = (src, o = {}) => [src, 'gallery', o];
const P = (src, o = {}) => [src, 'portrait', o];
const JOBS = [
  // Homepage hero. The ONE photograph on the site that is not the client's: their own shots
  // top out at 1440px (Facebook's ceiling) and read soft at hero size, so the opening picture
  // is a licensed Nairobi skyline instead — Unsplash photo-1669333490889-194e8f46a766, cropped
  // 1700x1700 from (120, 0) to keep the signage ("GRAFFINS COLLEGE", a shopfront at the right
  // edge) out of frame. Nothing on the page calls it one of their buildings.
  ['nairobi-skyline', 'square', {}],
  // LuckInn Ivy Residence, Westlands — the firm's own photographs of the apartments
  C('ivy-living'), ['ivy-living', 'hero', { fy: 0.52 }], G('ivy-living'),
  C('ivy-balcony'), P('ivy-balcony', { fx: 0.56 }), G('ivy-balcony'),
  C('ivy-dining'), G('ivy-dining'),
  C('ivy-bedroom-balcony', { fx: 0.52 }),
  P('ivy-bedroom-rose', { fx: 0.46 }), G('ivy-bedroom-rose'),
  G('ivy-bedroom-main'),
  G('ivy-bath', { fx: 0.55 }),
  P('ivy-hall'), G('ivy-hall'),
  // Stills the firm publishes for its other Nairobi stock (Syokimau, Kileleshwa), lifted from
  // their own listing reels at 1600px. Softer than the LuckInn Ivy photographs — they are video
  // frames — so they are used at card and gallery size, never as a page hero.
  C('reel-living-white'), P('reel-living-white'), G('reel-living-white'),
  C('reel-lounge', { fy: 0.46 }), P('reel-lounge', { fy: 0.46 }), G('reel-lounge', { fy: 0.46 }),
  C('reel-garden-living', { fy: 0.5 }), P('reel-garden-living', { fy: 0.5 }), G('reel-garden-living', { fy: 0.5 }),
  C('reel-dining-glass', { fy: 0.48 }), P('reel-dining-glass', { fy: 0.48 }), G('reel-dining-glass', { fy: 0.48 }),
  C('reel-court', { fy: 0.52 }), P('reel-court', { fy: 0.52 }), G('reel-court', { fy: 0.52 }),
  // Embassy Residence, Ring Road Parklands — the developer's marketing renders, forwarded by
  // the client on 2026-12-11 with the price table. These are CGI, not photographs: the site
  // labels them as such (see `imagery` on the listing in site-data.mjs), and the alt text says
  // so too. They arrive at web resolution (1024px, one at 1500, the tower at 768x960), so like
  // the reel stills they are card, portrait and gallery sizes only and never a page hero.
  // Only `emb-pool` takes a cover crop (it is the card and the listing's opening picture);
  // the night-lounge render the client sent alongside these is 1024x449 and too short for a
  // gallery or portrait crop at all, so it is left out rather than blown up. Most gallery
  // crops land under 691px and so emit the 640 step only — that is what a 1024px render has.
  C('emb-pool', { fy: 0.56 }), G('emb-pool', { fy: 0.56 }),
  P('emb-tower', { fy: 0.46 }),
  G('emb-garden'), G('emb-courtyard'), G('emb-grounds'), G('emb-badminton'),
  G('emb-entrance'), G('emb-arrival', { fy: 0.56 }),
  // The agency principal's own portrait, sent by the client on 2026-12-09 as the original file
  // (1080x1334, 4:5 already — the portrait shape crops almost nothing and never upscales it).
  // This replaces the phone screenshot of another portal's profile card he sent the day before,
  // which was ~553x347 inside and would have upscaled 3x. Portrait only: it is a studio shot on
  // a flat grey ground, so it belongs in the agent card and nowhere else on the site.
  P('agent-portrait'),
  // extra portrait crops for the editorial columns on the homepage
  P('ivy-living', { fx: 0.42 }), P('ivy-dining', { fx: 0.54 }), P('ivy-bedroom-balcony', { fx: 0.58 }),
  P('ivy-bedroom-main', { fx: 0.6 }), P('ivy-bath', { fx: 0.52 }),
];

const kb = (p) => (statSync(p).size / 1024).toFixed(0) + 'KB';
const suffix = { cover: '', gallery: '-g', portrait: '-p', hero: '-hero', square: '-sq' };
const manifest = {};
const written = new Set();
let total = 0;

for (const [src, shape, { fx = 0.5, fy = 0.5, zoom = 1 }] of JOBS) {
  const file = `${SRC}/${src}.jpg`;
  const { width: W, height: H } = await sharp(file).metadata();
  const { ratio, widths, avif, q } = SHAPES[shape];
  const webpOpts = { ...WEBP, ...(q ? { quality: q.webp } : {}) };
  const avifOpts = { ...AVIF, ...(q ? { quality: q.avif } : {}) };
  let cw = Math.min(W, H * ratio) * zoom;
  let ch = cw / ratio;
  cw = Math.round(cw); ch = Math.round(ch);
  const left = Math.round(Math.min(Math.max(fx * W - cw / 2, 0), W - cw));
  const top = Math.round(Math.min(Math.max(fy * H - ch / 2, 0), H - ch));
  const slug = src.replace(/-p$/, '') + suffix[shape];
  const crop = sharp(file).extract({ left, top, width: cw, height: ch });
  const ws = widths.filter((w) => w <= cw);
  if (!ws.length) throw new Error(`${slug}: crop ${cw}px is narrower than every width`);
  // The listed widths are the shape's ideal ladder; a source photo rarely lands on one of them.
  // Where the crop is appreciably wider than the largest width that fits, emit it at its own
  // width too — otherwise the browser upscales the file it has (a 1152px hero stretched across
  // a 1920px viewport) and the picture reads soft.
  if (cw > ws[ws.length - 1] * 1.08) ws.push(cw);
  for (const w of ws) {
    const base = crop.clone().resize({ width: w });
    const wp = `${OUT}/${slug}-${w}.webp`;
    await base.clone().webp(webpOpts).toFile(wp);
    written.add(wp); total += statSync(wp).size;
    let line = `${slug}-${w}: webp ${kb(wp)}`;
    if (avif) {
      const a = `${OUT}/${slug}-${w}.avif`;
      await base.clone().avif(avifOpts).toFile(a);
      written.add(a); total += statSync(a).size;
      line += `  avif ${kb(a)}`;
    }
    console.log(line);
  }
  const maxW = ws[ws.length - 1];
  manifest[slug] = { widths: ws, w: maxW, h: Math.round(maxW / ratio), avif: !!avif };

  // every cover also gets a 1200×630 JPEG share card (og:image) — JPEG, because link previews in
  // WhatsApp, Facebook and LinkedIn render it everywhere
  if (shape === 'cover') {
    const r = 1200 / 630;
    let ow = Math.min(W, H * r) * zoom, oh = ow / r;
    ow = Math.round(ow); oh = Math.round(oh);
    const ol = Math.round(Math.min(Math.max(fx * W - ow / 2, 0), W - ow));
    const ot = Math.round(Math.min(Math.max(fy * H - oh / 2, 0), H - oh));
    const og = `${OUT}/${slug}-og.jpg`;
    await sharp(file).extract({ left: ol, top: ot, width: ow, height: oh }).resize(1200, 630).jpeg({ quality: 80, mozjpeg: true }).toFile(og);
    written.add(og); total += statSync(og).size;
    manifest[`${slug}-og`] = { file: `${slug}-og.jpg`, w: 1200, h: 630 };
  }
}

// stale outputs from an earlier set go
for (const f of readdirSync(OUT)) {
  const p = `${OUT}/${f}`;
  if (/\.(webp|avif|jpg)$/.test(f) && !written.has(p)) { unlinkSync(p); console.log('removed', p); }
}
writeFileSync(`${OUT}/manifest.json`, JSON.stringify(manifest, null, 1) + '\n');
console.log(`done — ${(total / 1048576).toFixed(1)}MB written, ${Object.keys(manifest).length} images in manifest.json`);
