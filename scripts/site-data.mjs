import { readFileSync } from 'node:fs';

/* ============================================================================================
   SITE DATA — the one file to edit when this site is set up for a client.

   1. BRAND      company name, logo, phone / WhatsApp, email, office, hours, social links
   2. THEME      the two brand colours (+ their working shades) — apply with
                 `node scripts/apply-theme.mjs`
   3. LOCATIONS  the areas the client works in (filters, footer, contact page)
   4. LISTINGS   properties and developments: one page each, plus every card on the site

   After editing:  node scripts/build-pages.mjs  (then rebuild Tailwind — see CLAUDE.md)

   SET UP FOR: Evolve Pearl Estates, Nairobi.
   Every detail below — the name, the phone number, the email, the positioning line, the
   LuckInn Ivy Residence listing and its prices, areas and amenities — is taken from the firm's
   own Facebook page and evolvepearl.merlin.site. Nothing here is invented. Where the firm has
   not published something (a payment plan, construction milestones), this file leaves it out
   rather than filling it in.
   ============================================================================================ */

/* ---------- 1. BRAND ---------- */
export const BRAND = {
  name: 'Evolve Pearl Estates',
  descriptor: 'Nairobi Real Estate',              // the small line under the wordmark
  // A client logo for DARK grounds (light artwork), e.g. 'brand_assets/client-logo.svg'.
  // null = the built-in wordmark: the mark below + the company name set in Montserrat.
  logo: null,
  logoSize: [200, 80],
  mark: 'brand_assets/mark.svg',                  // the house-and-branch mark, from their logo
  tagline: 'Buy, sell, rent and invest in Nairobi property.',
  summary: 'A progressive, proactive agency handling residential and commercial sales, rentals and property management in and around Nairobi — from the first viewing to the keys.',
  services: ['Residential sales', 'Commercial sales', 'Rentals & leasing', 'Property management'],
  phone: '+254 725 880133',
  phoneTel: '+254725880133',
  whatsapp: '254725880133',                       // digits only, country code first
  email: 'evolvepearl@gmail.com',
  // The firm's own domain, live since 2026-12-17. Canonical URLs, share images, structured data
  // and sitemap.xml are all built from it, so it must be the domain buyers actually land on —
  // never the .vercel.app deployment URL, which still serves the same build but is not the site.
  siteUrl: 'https://evolvepearlestates.co.ke',
  // Was `true` for the whole pitch: the build carries a real firm's name, logo, photographs and
  // phone number, so while it lived only at a .vercel.app address no search engine was allowed
  // to present it as Evolve Pearl's own site. Both conditions for turning it off are now met —
  // the client has engaged, and siteUrl above is their own domain — so the site indexes.
  // The deployment URL is kept out of the index by an X-Robots-Tag header in vercel.json,
  // scoped to that host; robots.txt cannot do it, because it is one file served by both.
  noindex: false,
  // Office, as the firm gave it on 2026-12-05. `office` is the display block (footer, contact
  // page); `postal` is the same address typed out for schema.org, because splitting a display
  // line on commas guesses the parts wrong.
  office: ['Next Gen Mall, Mombasa Road', 'Nairobi, Kenya'],
  postal: { streetAddress: 'Next Gen Mall, Mombasa Road', addressLocality: 'Nairobi', addressRegion: 'Nairobi County' },
  // His own, given on WhatsApp on 2026-12-29: "9 am to 5:30 pm, Daily". `hours` is what the contact
  // page and every listing's enquiry card print; `openingHours` is the same thing for schema.org.
  // Change both together.
  hours: ['Open daily 9 am–5:30 pm'],
  openingHours: ['Mo-Su 09:00-17:30'],
  social: {
    facebook: 'https://www.facebook.com/people/Evolve-Pearl-Estates/61594471690172/',
    // Supplied by the client on 2026-12-09 (screenshots of both profiles). Neither was findable
    // from their channels or a search, which is why they sat null until he sent them — a guessed
    // URL would have sent his buyers to a stranger's account. Both check out against the firm:
    // the same black-and-gold mark, the same number (0725 880133) and the same merlin.site link.
    // Note the two names differ — Instagram is "Evolve Pearl Estates", TikTok is "Evolve Pearl
    // Realty", the same split their logo and Facebook cover already show.
    instagram: 'https://www.instagram.com/evolvepearl/',
    tiktok: 'https://www.tiktok.com/@evolvepearlrealty',
  },

  /* Google Tag Manager's container for this website ("GTM-…"). null = nothing of Google's on the
     site, and no notice asking about it. Google Analytics is set up INSIDE Tag Manager: never put
     its own "G-…" tag on the pages as well, or every visit is counted twice. */
  tagManager: 'GTM-NC4867LS',

  // Their own claim about their track record, given by the client on WhatsApp 2026-12-05.
  // It is their figure, not ours, and it is not verifiable from any channel they publish —
  // if it is wrong, change the number here and rebuild. Set to null to drop the band.
  track: { deals: 989, label: 'Completed transactions', note: 'Sales, lettings and management hand-overs since the firm opened' },
  currency: 'KES',
  disclaimer: 'Prices, availability and specifications are subject to change. Images are for illustration.',
};

export const waLink = (text) => `https://wa.me/${BRAND.whatsapp}?text=${encodeURIComponent(text)}`;
export const emailDomain = BRAND.email.split('@')[1];

/* ---------- 2. THEME ----------
   Taken from the firm's own logo: thin champagne-gold line art on a near-black ground, with a
   pearl-white paper and a muted olive drawn from the branch in the mark. `primary` is the dark
   brand colour (nav, buttons, dark grounds), `accent` the gold. scripts/apply-theme.mjs rewrites
   every stylesheet, page and script from the last applied palette to this one;
   scripts/check-contrast.mjs then proves the text pairs still read. */
/* Light and fresh (2026-12-05): the near-black grounds became a deep garden green, taken from
   the olive branch in the firm's own logo rather than invented, and the page sits on a green
   off-white. The champagne gold is untouched — it is the one colour sampled straight from their
   mark, and brass on deep green is what keeps this from reading like a generic mint template. */
export const THEME = {
  primary: '#24433B',       // nav, buttons, surfaces            (tailwind: forest)
  primaryDeep: '#1B352E',   // footer, dark sections             (deep)
  primaryDarkest: '#102320',// hero scrims                       (darkest)
  primaryHover: '#2F5248',  // nav links on white
  ink: '#1B2A26',           // body text
  muted: '#566B63',         // secondary text                    (sage)
  accent: '#C3A456',        // rules, icons, accents on dark     (gold)
  accentText: '#6F5A1C',    // accent as text on light grounds   (goldtext)
  accentLight: '#E8DCA8',   // champagne, sampled from the logo  (lightGold)
  accentHover: '#D4B872',   // gold button hover
  accentWash: '#F5F1E1',    // accent tint ground                (goldsoft)
  ground: '#EAF0E9',        // pale section ground               (limestone)
  paper: '#F8FBF8',         // page base — pearl                 (paper)
  line: '#DBE4D9',          // hairlines                         (line)
  cool: '#B2C3A6',          // olive, dark grounds only          (clay)
  coolText: '#3F5C4C',      // olive as text on light            (claydeep)
  coolWash: '#EDF3EB',      // pale card ground                  (claysoft)
  /* literals the design uses outside the roles above — carried through the same rewrite */
  eyebrow: '#4F6159',
  buildCap: '#2D3C36',
  hint: '#55665F',
  readonlyBg: '#EFF4EE',
  rule1: '#E4ECE2',
  rule2: '#CFDBCC',
  rule3: '#B3C2AE',
  greyDecor: '#9BA89A',
  goldTint: '#E6E0BE',
  rule4: '#E6EDE4',
  rule5: '#E3EBE1',
  goldMid: '#D9BE75',
  rule6: '#D3DED0',
  goldSoftHover: '#CBD2BC',
  rule7: '#C9D6C5',
  goldHoverTint: '#E5D7AC',
};

/* ---------- 3. LOCATIONS ---------- */
/* Budget bands for the search filters, in millions of KES. A listing matches a band when any
   of its unit prices falls inside it — not just its headline "from" price, or a development
   whose units run 7M to 40M would never appear under "25M and above". `max: null` = no ceiling. */
// ---------------------------------------------------------------------------
// TESTIMONIALS
//
// The client asked (2026-12-05) to see this section, with the intention of replacing the
// contents with real client quotes. So it renders in its WAITING state: the real layout,
// the real type, the real card, with the quote slot showing what goes there instead of
// words attributed to a person who does not exist. She sees the design and what to send.
//
// To go live: give an entry a `quote` and a `name` and drop `placeholder`. Mixed is fine —
// real ones render as quotes, the rest keep waiting. When every entry is real, the "your
// clients' words" band label disappears on its own.
/* ---------- the agent ----------
   The firm names no staff on any channel they publish, which is why AGENTS was removed and the
   homepage has a contact band rather than a team grid. On 2026-12-08 the client offered his own
   photograph so buyers can put a face to the desk.

   It renders as a WAITING SLOT while `placeholder: true` — a framed space saying a photograph
   goes there, so the client can see where his face will sit before he sends it. No stand-in
   face, no invented name, no invented title: exactly how TESTIMONIALS waits. Set it to `null`
   to drop the card entirely.

   THE PHOTOGRAPH IS IN (2026-12-09). The client sent the original file — a studio portrait,
   1080x1334, already 4:5, so the portrait shape crops 13px off the width and never upscales it.
   It is `agent-portrait` in stock-source and `agent-portrait-p` in the manifest (480 / 800 /
   1067). It replaces the phone screenshot of another portal's profile card he sent the day
   before, which held about 553x347 and would have upscaled roughly 3x.

   THE NAME AND TITLE ARE HIS OWN, given by the client in writing on 2026-12-10: William Akumu,
   "Real Estate Agent & Investment Advisor". Not taken off that portal card — he wrote them out
   himself, which is what the card needed. Set verbatim, in his capitalisation, including the
   ampersand; `esc()` handles the & on the page. Investment advice is on the services list their
   own link-in-bio publishes, so the title does not claim anything the firm does not.

   This is the only named person on the site. Changing either field means changing who the site
   says he is — do it only on his word, in writing, and never from another portal's profile.

   `alt` defaults to "<name>, <title>"; `phone`/`whatsapp` fall back to BRAND's.

   Shape:  { name, title, photo, alt, bio, phone, whatsapp }
   `photo` is a slug in brand_assets/optimized (add it to JOBS in optimize-images.mjs with the
   `portrait` shape, then run it); `phone`/`whatsapp` are optional and fall back to BRAND's. */
export const AGENT = {
  name: 'William Akumu',
  title: 'Real Estate Agent & Investment Advisor',
  photo: 'agent-portrait-p',
};

/* Real, named clients, supplied by the firm on 2026-12-08 and confirmed as people who are happy
   to be quoted by name. Quoted verbatim — no tightening, no invented roles, no invented dates:
   a testimonial is the client's sentence or it is nothing. An entry needs both `quote` and
   `name` to render as a quote; without them it renders as a waiting slot, and an empty array
   drops the band. Never populate this with invented people — see the note in CLAUDE.md. */
export const TESTIMONIALS = [
  {
    name: 'James Mwangi',
    quote: 'Absolutely amazing service from start to finish. The team made finding our dream home so much easier. Communication was excellent, and they guided us through every step. Highly recommended!',
  },
  {
    name: 'Sarah Mitchell',
    quote: 'A truly professional experience. The team understood exactly what we were looking for and found us a beautiful property. The entire process was smooth, transparent and stress-free.',
  },
  {
    name: 'David Otieno',
    quote: 'I had been looking for the right investment property for months. Their knowledge of the local market and attention to detail made all the difference. Excellent service!',
  },
  {
    name: 'Amina Hassan',
    quote: 'From the first viewing to the final paperwork, everything was handled professionally. They were patient, responsive and genuinely committed to helping us find the perfect home.',
  },
];

export const BUDGETS = [
  { value: '0-5',   label: 'Under KES 5M',     min: 0,  max: 5 },
  { value: '5-15',  label: 'KES 5M \u2013 15M',    min: 5,  max: 15 },
  { value: '15-25', label: 'KES 15M \u2013 25M',   min: 15, max: 25 },
  { value: '25-',   label: 'KES 25M and above', min: 25, max: null },
];

export const REGIONS = { nairobi: 'Nairobi', coast: 'The Coast' };
export const LOCATIONS = {
  westlands: { label: 'Westlands', region: 'nairobi', city: 'Nairobi', blurb: 'Nairobi’s business and dining district, ten minutes from the CBD.' },
  kilimani: { label: 'Kilimani', region: 'nairobi', city: 'Nairobi', blurb: 'Leafy, central and close to Yaya Centre and the Arboretum.' },
  lavington: { label: 'Lavington', region: 'nairobi', city: 'Nairobi', blurb: 'Quiet residential roads, gardens and some of the city’s best schools.' },
  kileleshwa: { label: 'Kileleshwa', region: 'nairobi', city: 'Nairobi', blurb: 'Apartment living on quiet streets between Westlands and Kilimani.' },
  'upper-hill': { label: 'Upper Hill', region: 'nairobi', city: 'Nairobi', blurb: 'Head offices, hospitals and Grade A commercial space.' },
  karen: { label: 'Karen', region: 'nairobi', city: 'Nairobi', blurb: 'Large plots, mature gardens and houses on the edge of the city.' },
  syokimau: { label: 'Syokimau', region: 'nairobi', city: 'Nairobi', blurb: 'New-build apartments off Mombasa Road, by Gateway Mall and the SGR station.' },
  parklands: { label: 'Parklands', region: 'nairobi', city: 'Nairobi', blurb: 'Established residential streets off Ring Road, close to Karura Forest and Westlands.' },
  // Added 2026-12-21: the client sent this list (screen recording of the dashboard's "Where it
  // is" menu + 21 names) so he can file listings there. Being here makes an area CHOOSABLE in
  // the dashboard and the enquiry form; the search filters still offer only areas that have a
  // listing (locationOptions), so none of these is a dead end on the site.
  riverside: { label: 'Riverside', region: 'nairobi', city: 'Nairobi', blurb: 'Offices and apartments along Riverside Drive, between Westlands and Chiromo.' },
  kitisuru: { label: 'Kitisuru', region: 'nairobi', city: 'Nairobi', blurb: 'Low-density homes on large, leafy plots north of Westlands.' },
  loresho: { label: 'Loresho', region: 'nairobi', city: 'Nairobi', blurb: 'A quiet residential estate north-west of Westlands, beside Kitisuru.' },
  gigiri: { label: 'Gigiri', region: 'nairobi', city: 'Nairobi', blurb: 'Home to the United Nations offices in Nairobi and a number of embassies.' },
  runda: { label: 'Runda', region: 'nairobi', city: 'Nairobi', blurb: 'Houses on large plots in a quiet estate north of the city, next to Gigiri.' },
  'valley-arcade': { label: 'Valley Arcade', region: 'nairobi', city: 'Nairobi', blurb: 'The streets around the Valley Arcade shopping centre on Gitanga Road, Lavington.' },
  'ngong-road': { label: 'Ngong Road', region: 'nairobi', city: 'Nairobi', blurb: 'The main road west from the city centre, past Adams Arcade and The Junction.' },
  'mombasa-road': { label: 'Mombasa Road', region: 'nairobi', city: 'Nairobi', blurb: 'The corridor south-east of the city centre, towards JKIA and Syokimau.' },
  ruiru: { label: 'Ruiru', region: 'nairobi', city: 'Kiambu', blurb: 'A growing town off the Thika Superhighway, north-east of Nairobi.' },
  // Added 2026-12-24 (client's ask), with stock in both: Loftel Ruaka and a house on Peponi Road.
  ruaka: { label: 'Ruaka', region: 'nairobi', city: 'Kiambu', blurb: 'A fast-growing town just north of the city, off Limuru Road beside Runda.' },
  thigiri: { label: 'Thigiri', region: 'nairobi', city: 'Nairobi', blurb: 'Quiet, leafy residential roads off Peponi Road, between Spring Valley and Gigiri.' },
  // Added 2026-12-26 (client's ask). Ruiru was already here. "Sabaki utawala" filed as two
  // places: Sabaki is off Mombasa Road by Athi River, Utawala off the Eastern Bypass.
  'tatu-city': { label: 'Tatu City', region: 'nairobi', city: 'Kiambu', blurb: 'A planned new city off the Northern Bypass, near Ruiru in Kiambu County.' },
  kiambu: { label: 'Kiambu', region: 'nairobi', city: 'Kiambu', blurb: 'Kiambu town and its surroundings, north of Nairobi along Kiambu Road.' },
  mugutha: { label: 'Mugutha', region: 'nairobi', city: 'Kiambu', blurb: 'A residential area of Ruiru, in Kiambu County, off the Eastern Bypass.' },
  kabete: { label: 'Kabete', region: 'nairobi', city: 'Kiambu', blurb: 'Residential areas north-west of Westlands, in Kiambu County.' },
  'lower-kabete': { label: 'Lower Kabete', region: 'nairobi', city: 'Nairobi', blurb: 'Quiet roads along Lower Kabete Road, north-west of Westlands near Spring Valley.' },
  utawala: { label: 'Utawala', region: 'nairobi', city: 'Nairobi', blurb: 'A fast-growing residential area off the Eastern Bypass, east of the city.' },
  sabaki: { label: 'Sabaki', region: 'nairobi', city: 'Machakos', blurb: 'A residential area off Mombasa Road, near Athi River.' },
  'athi-river': { label: 'Athi River', region: 'nairobi', city: 'Machakos', blurb: 'A town on Mombasa Road, south-east of Nairobi beyond Syokimau.' },
  kitengela: { label: 'Kitengela', region: 'nairobi', city: 'Kajiado', blurb: 'A busy town on the Namanga Road, south of Nairobi beyond Athi River.' },
  'rongai-gitaka': { label: 'Rongai Gitaka', region: 'nairobi', city: 'Kajiado', blurb: 'Gitaka, a residential area of Ongata Rongai off Magadi Road, south-west of Nairobi.' },
  langata: { label: 'Langata', region: 'nairobi', city: 'Nairobi', blurb: 'A leafy suburb in the south-west of Nairobi, beside the national park and Karen.' },
  kikuyu: { label: 'Kikuyu', region: 'nairobi', city: 'Kiambu', blurb: 'A town in Kiambu County west of Nairobi, on the Southern Bypass and the old Nakuru road.' },
  'kikuyu-kamangu': { label: 'Kikuyu Kamangu', region: 'nairobi', city: 'Kiambu', blurb: 'Kamangu, a growing residential area of Kikuyu in Kiambu County, west of Nairobi.' },
  'south-b': { label: 'South B', region: 'nairobi', city: 'Nairobi', blurb: 'A residential estate south of the city centre, between Mombasa Road and the Industrial Area.' },
  'south-c': { label: 'South C', region: 'nairobi', city: 'Nairobi', blurb: 'A residential estate south of the city centre, between Mombasa Road and Langata Road.' },
  ngong: { label: 'Ngong', region: 'nairobi', city: 'Kajiado', blurb: 'A town at the foot of the Ngong Hills, south-west of Nairobi.' },
  nyali: { label: 'Nyali', region: 'coast', city: 'Mombasa', blurb: 'Mombasa’s north-coast suburb across Nyali Bridge, close to the beach.' },
  mtwapa: { label: 'Mtwapa', region: 'coast', city: 'Kilifi', blurb: 'A coastal town on Mtwapa Creek, north of Mombasa.' },
  vipingo: { label: 'Vipingo', region: 'coast', city: 'Kilifi', blurb: 'Coastal developments north of Mtwapa, in Kilifi County.' },
};

/* ---------- 3b. AREAS COVERED ----------
   The areas the firm works in, given by the client on 2026-12-08 for a band on the homepage.
   This is a COVERAGE claim, not an inventory claim: most of these carry no listing on the site
   today. That is also why they are not in LOCATIONS — LOCATIONS drives the search filters, and
   an option that can never return anything is a dead end for a buyer. The band links the areas
   that do have listings (with a count, taken from LISTINGS so it cannot go stale) and prints
   the rest as plain text, so nothing on the page claims stock the firm has not published.
   Order is the client's own. */
export const AREAS = [
  'Westlands', 'Kilimani', 'Kileleshwa', 'Lavington', 'Syokimau', 'South B',
  'Runda', 'Karen', 'Upper Hill', 'Muthaiga', 'Langata', 'Kitengela', 'CBD',
  // Added 2026-12-11, when the client sent a Parklands development to list. Not part of the
  // list he dictated on 2026-12-08 — it is here because he now has stock there, which is the
  // strongest version of a coverage claim.
  'Parklands',
];

/* ---------- 4. LISTINGS ----------
   kind      'development' (a project with units and floor plans) or 'property' (one home, plot
             or space). `construction`, `payment` and a unit's `available`/`total` counts are all
             optional — leave them out unless the developer has published them.
   purpose   'sale' | 'rent'
   type      what it is, as a buyer would say it ('Apartments', 'Villa', 'Office space', 'Land' …)
   status    the badge: 'Off-plan', 'Under construction', 'Completing 2027', 'For sale', 'To let'
   price     { label: shown on cards, num + unit + note: the spec strip, from: true = "from" }
   facts     the card's three figures; `spec` (optional) overrides the strip on the listing page
   images    names from brand_assets/optimized/manifest.json — cover (3:2), portrait (4:5),
             gallery (each a `-g` crop); `alt` describes what the photo shows
   plan      on a unit: a floor-plan key from scripts/floor-plans.mjs

   Source: Evolve Pearl Estates' own listing post for LuckInn Ivy Residence (1 December 2026) —
   layouts, areas, prices, amenities, location and completion date are quoted from it. */
const BASE_LISTINGS = [
  /* ---------------- developments ---------------- */
  {
    slug: 'luckinn-ivy-residence',
    kind: 'development',
    name: 'LuckInn Ivy Residence',
    purpose: 'sale',
    type: 'Apartments',
    category: 'residential',
    location: 'westlands',
    address: 'Mogotio Road, Westlands, Nairobi',
    status: 'Completing December 2026',
    featured: true,
    ref: 'LIR-01',
    intro: 'Twenty-three floors of three-bedroom apartments on Mogotio Road, just behind GTC, each with a DSQ and two balconies over Westlands.',
    headline: ['Twenty-three floors,', 'behind GTC.'],
    about: [
      'Every home is a three-bedroom apartment with a DSQ, in one of two layouts: 170 square metres or 176. Both come with two balconies, generous room sizes and elegant finishes, and both look out over Westlands.',
      'The building sits on Mogotio Road, a short walk behind GTC, which puts the malls, offices, restaurants and nightlife of Westlands within a few minutes. The development completes in December 2026.',
    ],
    price: { label: 'From KES 18.2M', num: '18.2', unit: 'M', note: 'from', from: true },
    beds: '3', baths: '3', area: '170–176', areaUnit: 'm²',
    facts: [['3', 'BR', 'plus DSQ'], ['2', '', 'balconies'], ['170', '', 'm² and up']],
    units: [
      { name: '3 bedrooms + DSQ', detail: 'Two balconies', beds: 3, baths: 3, size: '170 m²', sizeAlt: '1,830 sq ft', price: 'KES 18.2M', plan: '3br' },
      { name: '3 bedrooms + DSQ, larger', detail: 'Two balconies', beds: 3, baths: 3, size: '176 m²', sizeAlt: '1,894 sq ft', price: 'KES 22.2M', plan: '3br' },
    ],
    completion: 'December 2026',
    highlights: ['Two balconies in every home', '23 floors above Westlands', 'A short walk behind GTC'],
    amenities: ['Swimming pool', 'Fully equipped gym', 'Landscaped gardens', 'Children’s playground', 'Bar and lounge', 'Ample parking', 'Dedicated office space'],
    nearby: ['GTC — a short walk', 'Westlands shopping malls — minutes away', 'Westlands business hubs and offices', 'Restaurants and entertainment on the doorstep'],
    images: {
      cover: 'ivy-living', portrait: 'ivy-balcony-p', hero: 'ivy-living-hero',
      gallery: ['ivy-dining-g', 'ivy-bedroom-main-g', 'ivy-bath-g', 'ivy-hall-g'],
    },
    alt: {
      'ivy-living': 'Open living room with a curved sofa, floor-to-ceiling glass and a view over the treetops',
      'ivy-living-hero': 'Open living room with a curved sofa, floor-to-ceiling glass and a view over the treetops',
      'ivy-balcony-p': 'Covered balcony with a timber-lined ceiling, rattan armchairs and sliding glass into the living room',
      'ivy-dining-g': 'Dining room with a long oval table, upholstered chairs and a sculptural pendant light',
      'ivy-bedroom-main-g': 'Main bedroom with sheer curtains, a wide bed and an orange upholstered bench',
      'ivy-bath-g': 'Bathroom in stone tiling with a floating timber vanity and a glass shower screen',
      'ivy-hall-g': 'Hallway lined with timber doors and a recessed light trough along the ceiling',
    },
  },

  /* ---------------- Embassy Residence, Parklands ----------------
     Sent by the client on 2026-12-11: the price table, the amenity list, the location and the
     completion date, with nine of the developer's marketing renders. The figures below are
     his, unchanged — three layouts with their size ranges and starting prices, and the two
     amenity groups in the order he gave them.

     THE PROSE IS NOT HIS. What he forwarded was plainly lifted off a web page — the image alt
     text runs into the sentences ("…in Parklands, Nairobi.Embassy Residence Apartments…") — so
     copying it here would put another firm's marketing copy on his site. The facts are facts
     and they are the client's to publish; the sentences are written in this site's voice from
     those facts, as every other listing's are. "Shared facilities" was dropped from the
     amenity list: it is the heading of the section it sat in, not an amenity.

     THE PICTURES ARE RENDERS, not photographs — the building does not exist yet, it completes
     in March 2030. `imagery` prints "Artist's impression" on every gallery frame and each alt
     says so, because a buyer looking at a rooftop pool at sunset should not have to work out
     that nobody has swum in it. Nothing claimed here is more than he published: no yield, no
     appreciation figure, no unit counts, no payment terms — he gave none.

     Still to confirm with him: the developer's name (the renders are theirs and the site
     credits nobody), whether there is a deposit and payment schedule like Syokimau's, and
     whether 8.16M / 12.24M / 17.52M are current — they are precise enough to be a conversion
     off another currency, and a stale price is the one error a buyer acts on. */
  {
    slug: 'embassy-residence',
    kind: 'development',
    name: 'Embassy Residence',
    purpose: 'sale',
    type: 'Apartments',
    category: 'residential',
    location: 'parklands',
    address: 'Ring Road, Parklands, Nairobi',
    status: 'Completing March 2030',
    featured: true,
    ref: 'EMB-01',
    imagery: 'Artist’s impression',
    intro: 'One and two-bedroom apartments on Ring Road in Parklands, under a roof deck of pool, gym, sauna and gardens, completing March 2030.',
    headline: ['Three layouts,', 'one rooftop.'],
    about: [
      'Three layouts: a one-bedroom of 68 to 77 square metres, a two-bedroom of 102 to 149, and a two-bedroom with a DSQ of 146 to 152. Prices start at KES 8.16M.',
      'The building stands on Ring Road in Parklands, close to Karura Forest and within reach of the city’s business districts, malls, restaurants and hospitals. Nearly everything shared sits either at ground level or on the roof — concierge, reception, an all-day restaurant, a convenience shop, offices and a padel court below; pool, gym, sauna, gardens, a badminton court and the Zenith lounge above.',
      'It completes in March 2030, so every picture on this page is an artist’s impression rather than a photograph.',
    ],
    price: { label: 'From KES 8.16M', num: '8.16', unit: 'M', note: 'from', from: true },
    beds: '1–2', area: '68–152', areaUnit: 'm²',
    /* No price among the figures: the strip prints the price beside them already, and
       "8.16M FROM KES" next to "KES 8.16M FROM" reads like a fault. */
    facts: [['3', '', 'layouts'], ['1–2', 'BR', 'per home'], ['68', '', 'm² and up']],
    units: [
      { name: '1 bedroom', size: '68–77 m²', sizeAlt: '732–829 sq ft', price: 'KES 8.16M', beds: 1, plan: '1br' },
      { name: '2 bedrooms', size: '102–149 m²', sizeAlt: '1,098–1,604 sq ft', price: 'KES 12.24M', beds: 2, plan: '2br' },
      { name: '2 bedrooms + DSQ', size: '146–152 m²', sizeAlt: '1,572–1,636 sq ft', price: 'KES 17.52M', beds: 2, plan: '2br' },
    ],
    completion: 'March 2030',
    highlights: ['A rooftop of pool, gym, sauna and gardens', 'Padel and badminton courts', 'Karura Forest close by'],
    /* Every amenity the developer published, nothing pruned — a staff canteen and a management
       office are what tell a buyer the building is run and not just sold. The ORDER is ours:
       his list was grouped ground level then rooftop, which is how a building is drawn and not
       how it is read, so the ones a resident uses lead and the back-of-house ones trail. The
       order matters beyond this page: the guide band on properties.html ranks its row by how
       many listings carry each amenity, and twenty singles from one building would otherwise
       fill the tail of that row with waiting areas. */
    amenities: [
      'Swimming pool', 'Fully equipped gym', 'Sauna room', 'Landscaped rooftop garden',
      'Rooftop restaurant and café', 'Zenith rooftop lounge and music centre',
      'Party area and social lounge', 'Water bar', 'Padel court', 'Badminton court',
      'Children’s play area', 'All-day dining restaurant', '24-hour convenience shop',
      'Arrival concierge and reception lobby', 'Conference room', 'Meeting room',
      'Office spaces', 'Property management office', 'Waiting area', 'Staff canteen',
    ],
    nearby: ['Karura Forest close by', 'Nairobi’s business districts within easy reach', 'Shopping malls, restaurants and hospitals nearby'],
    images: {
      cover: 'emb-pool', portrait: 'emb-tower-p',
      gallery: ['emb-garden-g', 'emb-courtyard-g', 'emb-badminton-g', 'emb-entrance-g', 'emb-arrival-g', 'emb-grounds-g'],
    },
    alt: {
      'emb-pool': 'Artist’s impression of the rooftop pool at sunset, with loungers under parasols and the city beyond the water’s edge',
      'emb-pool-g': 'Artist’s impression of the rooftop pool at sunset, with loungers under parasols and the city beyond the water’s edge',
      'emb-tower-p': 'Artist’s impression of the tower seen head-on from the street, its curved balcony bands rising above a sculpted entrance canopy',
      'emb-garden-g': 'Artist’s impression of the landscaped rooftop garden at dusk, with mature trees, a curved sofa and parasols over the skyline',
      'emb-courtyard-g': 'Artist’s impression of the courtyard between the two blocks, with fountains in a dark reflecting pool and palms along the path',
      'emb-badminton-g': 'Artist’s impression of the rooftop badminton court in blue, enclosed by perforated screens planted with trailing greenery',
      'emb-entrance-g': 'Artist’s impression of the main entrance from the road, with the building name over a curved bronze canopy and palms at the kerb',
      'emb-arrival-g': 'Artist’s impression of the covered arrival court, with a car at the marked entrance and exit to the basement parking',
      'emb-grounds-g': 'Artist’s impression of the landscaped grounds, with a water channel curving past palms and a glazed ground-floor frontage',
    },
  },

  /* ---------------- the rest of their Nairobi stock ----------------
     Unit tables, prices, areas, amenities and payment terms are quoted from the firm's own
     listing reels. The photographs are stills from those reels: the firm publishes no caption
     saying which development each still belongs to, so the pairing below is a best read and
     should be confirmed with them before the site goes live. */
  {
    slug: 'new-apartments-syokimau',
    kind: 'development',
    name: 'New apartments in Syokimau',
    purpose: 'sale',
    type: 'Apartments',
    category: 'residential',
    location: 'syokimau',
    address: 'Syokimau, Nairobi — near Gateway Mall',
    status: 'For sale',
    featured: true,
    ref: 'SYK-01',
    intro: 'Studios through to four-bedroom homes beside Gateway Mall, from KES 4M, on a 20% deposit with the balance spread over one to two years.',
    headline: ['Seven layouts,', 'from four million.'],
    about: [
      'Seven layouts in one development, from a 34-square-metre studio to a four-bedroom home with a DSQ at 216 square metres. Every home comes with smart locks, Bluetooth lighting, smart bathroom mirrors and soundproof windows and doors.',
      'The site sits beside Gateway Mall in Syokimau, off Mombasa Road. Twenty per cent reserves a home and the balance is spread over twelve to twenty-four months, in cash, in instalments or by mortgage.',
    ],
    price: { label: 'From KES 4M', num: '4', unit: 'M', note: 'from', from: true },
    beds: 'Studio–4', area: '34–216', areaUnit: 'm²',
    facts: [['7', '', 'layouts'], ['34', '', 'm² and up'], ['4', 'M', 'from KES']],
    units: [
      { name: 'Studio', size: '34 m²', sizeAlt: '366 sq ft', price: 'KES 4M', beds: 0, plan: 'studio' },
      { name: '1 bedroom', size: 'On request', price: 'KES 5.1M', beds: 1, plan: '1br' },
      { name: '2 bedrooms', size: '97 m²', sizeAlt: '1,044 sq ft', price: 'KES 7.8M', beds: 2, plan: '2br' },
      { name: '2 bedrooms + DSQ', size: '111 m²', sizeAlt: '1,195 sq ft', price: 'KES 9.1M', beds: 2, plan: '2br' },
      { name: '3 bedrooms + DSQ', size: '152 m²', sizeAlt: '1,636 sq ft', price: 'KES 12.5M', beds: 3, plan: '3br' },
      { name: '3 bedrooms + DSQ, larger', size: '170 m²', sizeAlt: '1,830 sq ft', price: 'KES 13.8M', beds: 3, plan: '3br' },
      { name: '4 bedrooms + DSQ', size: '216 m²', sizeAlt: '2,325 sq ft', price: 'KES 16.8M', beds: 4, plan: '4br' },
    ],
    payment: [['20%', 'Deposit', 'on reservation'], ['80%', 'Balance', 'over 12 to 24 months']],
    paymentNote: 'Payable in cash, in instalments or by mortgage.',
    highlights: ['Smart locks and Bluetooth lighting', 'Soundproof windows and doors', 'Beside Gateway Mall, off Mombasa Road'],
    amenities: ['Swimming pool', 'Fully equipped gym', 'High-speed lifts', 'Children’s play area', 'Café lounge', 'Supermarket on site', 'Landscaped garden', 'Borehole', 'Backup generator', 'CCTV and security', 'Ample parking'],
    nearby: ['Gateway Mall — on the doorstep', 'Mombasa Road and the Expressway', 'Syokimau SGR station', 'JKIA — a short drive'],
    images: {
      cover: 'reel-living-white', portrait: 'reel-lounge-p',
      gallery: ['reel-lounge-g', 'reel-living-white-g'],
    },
    alt: {
      'reel-living-white': 'Open-plan living room and kitchen in white, with a ring pendant over the breakfast bar',
      'reel-living-white-g': 'Open-plan living room and kitchen in white, with a ring pendant over the breakfast bar',
      'reel-lounge-p': 'Lounge with a deep fabric sofa, a framed television wall and warm cove lighting',
      'reel-lounge-g': 'Lounge with a deep fabric sofa, a framed television wall and warm cove lighting',
    },
  },
  {
    slug: 'diamond-ivy-apartments',
    kind: 'development',
    name: 'Diamond Ivy Apartments',
    purpose: 'sale',
    type: 'Apartments',
    category: 'residential',
    location: 'kileleshwa',
    address: 'Mandera Road, Kileleshwa, Nairobi',
    status: 'For sale',
    featured: true,
    ref: 'DIA-01',
    intro: 'Eight layouts on Mandera Road, from a 60-square-metre one-bedroom at KES 7M to a five-bedroom duplex of 425 square metres.',
    headline: ['One bedroom to', 'a five-bed duplex.'],
    about: [
      'Eight layouts in one building on Mandera Road: a 60-square-metre one-bedroom, two- and three-bedroom homes in standard and ProMax sizes, four-bedroom homes with a DSQ, and a five-bedroom ProMax duplex of 425 square metres at the top.',
      'Kileleshwa puts you on quiet streets between Westlands and Kilimani, a few minutes from either. The building has a pool, a gym, high-speed lifts, a backup generator and manned security.',
    ],
    price: { label: 'From KES 7M', num: '7', unit: 'M', note: 'from', from: true },
    beds: '1–5', area: '60–425', areaUnit: 'm²',
    facts: [['8', '', 'layouts'], ['60', '', 'm² and up'], ['7', 'M', 'from KES']],
    units: [
      { name: '1 bedroom', size: '60 m²', sizeAlt: '646 sq ft', price: 'KES 7M', beds: 1, plan: '1br' },
      { name: '2 bedrooms', size: '125 m²', sizeAlt: '1,345 sq ft', price: 'KES 14M', beds: 2, plan: '2br' },
      { name: '2 bedrooms ProMax', size: '144 m²', sizeAlt: '1,550 sq ft', price: 'KES 15M', beds: 2, plan: '2br' },
      { name: '3 bedrooms + DSQ', size: '203 m²', sizeAlt: '2,185 sq ft', price: 'KES 19.5M', beds: 3, plan: '3br' },
      { name: '3 bedrooms ProMax + DSQ', size: '225 m²', sizeAlt: '2,422 sq ft', price: 'KES 20.5M', beds: 3, plan: '3br' },
      { name: '4 bedrooms + DSQ', size: '238 m²', sizeAlt: '2,562 sq ft', price: 'KES 21.8M', beds: 4, plan: '4br' },
      { name: '4 bedrooms ProMax + DSQ', size: '260 m²', sizeAlt: '2,799 sq ft', price: 'KES 26M', beds: 4, plan: '4br' },
      { name: '5 bedrooms ProMax + DSQ, duplex', size: '425 m²', sizeAlt: '4,575 sq ft', price: 'KES 40M', beds: 5, plan: 'villa' },
    ],
    highlights: ['Eight layouts in one building', 'A 425 m² duplex at the top', 'Quiet streets off Mandera Road'],
    amenities: ['Swimming pool', 'Fully equipped gym', 'High-speed lifts', 'Children’s play area', 'Backup generator', 'Electric fence', 'CCTV', 'Manned security', 'Parking'],
    nearby: ['Westlands — minutes away', 'Kilimani and Yaya Centre', 'Schools and clinics in Kileleshwa', 'The Arboretum'],
    images: {
      cover: 'reel-garden-living', portrait: 'reel-dining-glass-p',
      gallery: ['reel-dining-glass-g', 'reel-garden-living-g'],
    },
    alt: {
      'reel-garden-living': 'Living room with a pale sectional sofa and sliding doors open to a planted terrace',
      'reel-garden-living-g': 'Living room with a pale sectional sofa and sliding doors open to a planted terrace',
      'reel-dining-glass-p': 'Dining area seen through sliding glass, with a stone feature wall and a linear pendant',
      'reel-dining-glass-g': 'Dining area seen through sliding glass, with a stone feature wall and a linear pendant',
    },
  },
  {
    slug: 'mandera-road-kileleshwa',
    kind: 'development',
    name: 'Mandera Road homes, Kileleshwa',
    purpose: 'sale',
    type: 'Apartments',
    category: 'residential',
    location: 'kileleshwa',
    address: 'Mandera Road, Kileleshwa, Nairobi',
    status: 'Ready to occupy',
    featured: false,
    ref: 'MAN-01',
    intro: 'Large two- and three-bedroom homes on Mandera Road, ready to occupy, from 166 square metres and KES 15.5M.',
    headline: ['Ready to occupy,', 'from 166 square metres.'],
    about: [
      'Six layouts, all of them generous: a two-bedroom with a staff quarter at 166 square metres, three-bedroom homes with a study from 180, and four ProMax layouts between 208 and 236 square metres, each with a study and its own DSQ type.',
      'The homes are finished and ready to occupy. Twenty per cent reserves one, with the balance spread over the construction period.',
    ],
    price: { label: 'From KES 15.5M', num: '15.5', unit: 'M', note: 'from', from: true },
    beds: '2–3', area: '166–236', areaUnit: 'm²',
    facts: [['6', '', 'layouts'], ['166', '', 'm² and up'], ['15.5', 'M', 'from KES']],
    units: [
      { name: '2 bedrooms + SQ', size: '166 m²', sizeAlt: '1,787 sq ft', price: 'From KES 15.5M', beds: 2, plan: '2br' },
      { name: '3 bedrooms + study', size: '180 m²', sizeAlt: '1,938 sq ft', price: 'From KES 19M', beds: 3, plan: '3br' },
      { name: '3 bedrooms ProMax + study, DSQ type C', size: '208 m²', sizeAlt: '2,239 sq ft', price: 'KES 21.5M', beds: 3, plan: '3br' },
      { name: '3 bedrooms ProMax + study, DSQ type E', size: '212 m²', sizeAlt: '2,282 sq ft', price: 'KES 20.5M', beds: 3, plan: '3br' },
      { name: '3 bedrooms ProMax + study, DSQ type D', size: '226 m²', sizeAlt: '2,433 sq ft', price: 'KES 21.5M', beds: 3, plan: '3br' },
      { name: '3 bedrooms ProMax + study, DSQ type B', size: '236 m²', sizeAlt: '2,540 sq ft', price: 'KES 22M', beds: 3, plan: '3br' },
    ],
    payment: [['20%', 'Deposit', 'on reservation'], ['80%', 'Balance', 'over the construction period']],
    highlights: ['Finished and ready to occupy', 'Every layout over 160 m²', 'A study in all but the two-bedroom'],
    amenities: ['Parking', 'Backup generator', 'CCTV', 'Manned security'],
    nearby: ['Westlands — minutes away', 'Kilimani and Yaya Centre', 'Schools and clinics in Kileleshwa', 'The Arboretum'],
    images: {
      cover: 'reel-court', portrait: 'reel-court-p',
      gallery: ['reel-court-g', 'reel-dining-glass-g'],
    },
    alt: {
      'reel-court': 'Paved courtyard between two rows of houses, with clipped hedges and parking bays',
      'reel-court-p': 'Paved courtyard between two rows of houses, with clipped hedges and parking bays',
      'reel-court-g': 'Paved courtyard between two rows of houses, with clipped hedges and parking bays',
      'reel-dining-glass-g': 'Dining area seen through sliding glass, with a stone feature wall and a linear pendant',
    },
  },

  /* ---------------- the two homes on sale in it ---------------- */
  {
    slug: 'luckinn-ivy-3-bed-170',
    kind: 'property',
    name: 'LuckInn Ivy — 3 Bed + DSQ, 170 m²',
    purpose: 'sale',
    type: 'Apartment',
    category: 'residential',
    location: 'westlands',
    address: 'Mogotio Road, Westlands, Nairobi',
    status: 'For sale',
    featured: true,
    ref: 'LIR-170',
    intro: 'A 170-square-metre three-bedroom apartment with a DSQ and two balconies, in the LuckInn Ivy tower behind GTC.',
    headline: ['Three bedrooms, a DSQ,', 'and two balconies.'],
    about: [
      'The layout gives three bedrooms and a domestic staff quarter across 170 square metres, with two balconies — one off the living room, one off a bedroom — and elegant finishes throughout.',
      'The building completes in December 2026 and shares a pool, a gym, landscaped gardens, a playground, a bar and lounge, a dedicated office space and ample parking.',
    ],
    price: { label: 'KES 18.2M', num: '18.2', unit: 'M', note: 'asking price' },
    beds: '3', baths: '3', area: '170', areaUnit: 'm²',
    facts: [['3', 'BR', 'plus DSQ'], ['2', '', 'balconies'], ['170', '', 'm²']],
    tenure: 'Sale', year: 'Completing December 2026', furnished: 'Unfurnished',
    features: ['Three bedrooms plus a DSQ', 'Two balconies', '170 m² of internal area', 'Swimming pool and gym', 'Landscaped gardens and playground', 'Bar and residents’ lounge', 'Dedicated office space', 'Ample parking'],
    nearby: ['GTC — a short walk', 'Westlands shopping malls — minutes away', 'Westlands business hubs and offices', 'Restaurants and entertainment on the doorstep'],
    images: {
      cover: 'ivy-bedroom-balcony', portrait: 'ivy-hall-p',
      gallery: ['ivy-living-g', 'ivy-balcony-g', 'ivy-hall-g'],
    },
    alt: {
      'ivy-bedroom-balcony': 'Bedroom seen from its balcony, with a timber feature wall behind the bed and a lounger outside',
      'ivy-hall-p': 'Hallway lined with timber doors and a recessed light trough along the ceiling',
      'ivy-living-g': 'Open living room with a curved sofa, floor-to-ceiling glass and a view over the treetops',
      'ivy-balcony-g': 'Covered balcony with a timber-lined ceiling, rattan armchairs and sliding glass into the living room',
      'ivy-hall-g': 'Hallway lined with timber doors and a recessed light trough along the ceiling',
    },
  },
  {
    slug: 'luckinn-ivy-3-bed-176',
    kind: 'property',
    name: 'LuckInn Ivy — 3 Bed + DSQ, 176 m²',
    purpose: 'sale',
    type: 'Apartment',
    category: 'residential',
    location: 'westlands',
    address: 'Mogotio Road, Westlands, Nairobi',
    status: 'For sale',
    featured: true,
    ref: 'LIR-176',
    intro: 'The larger of the two LuckInn Ivy layouts: 176 square metres, three bedrooms, a DSQ and two balconies over Westlands.',
    headline: ['The larger layout,', 'six metres more of it.'],
    about: [
      'Six square metres more than the 170 layout, spread across the living space and the bedrooms. Three bedrooms, a DSQ and two balconies, with the same finishes and the same view over Westlands.',
      'The building completes in December 2026 and shares a pool, a gym, landscaped gardens, a playground, a bar and lounge, a dedicated office space and ample parking.',
    ],
    price: { label: 'KES 22.2M', num: '22.2', unit: 'M', note: 'asking price' },
    beds: '3', baths: '3', area: '176', areaUnit: 'm²',
    facts: [['3', 'BR', 'plus DSQ'], ['2', '', 'balconies'], ['176', '', 'm²']],
    tenure: 'Sale', year: 'Completing December 2026', furnished: 'Unfurnished',
    features: ['Three bedrooms plus a DSQ', 'Two balconies', '176 m² of internal area', 'Swimming pool and gym', 'Landscaped gardens and playground', 'Bar and residents’ lounge', 'Dedicated office space', 'Ample parking'],
    nearby: ['GTC — a short walk', 'Westlands shopping malls — minutes away', 'Westlands business hubs and offices', 'Restaurants and entertainment on the doorstep'],
    images: {
      cover: 'ivy-dining', portrait: 'ivy-bedroom-rose-p',
      gallery: ['ivy-bedroom-rose-g', 'ivy-bedroom-main-g', 'ivy-bath-g'],
    },
    alt: {
      'ivy-dining': 'Dining room with a long oval table, upholstered chairs and a sculptural pendant light',
      'ivy-bedroom-rose-p': 'Bedroom in dusty rose with a fluted headboard and a wide window over the rooftops',
      'ivy-bedroom-rose-g': 'Bedroom in dusty rose with a fluted headboard and a wide window over the rooftops',
      'ivy-bedroom-main-g': 'Main bedroom with sheer curtains, a wide bed and an orange upholstered bench',
      'ivy-bath-g': 'Bathroom in stone tiling with a floating timber vanity and a glass shower screen',
    },
  },

  /* ---------------- ready homes, priced one by one in their reels ---------------- */
  {
    slug: 'syokimau-2-bed-ready',
    kind: 'property',
    name: 'Syokimau — 2 Bed, ready to occupy',
    purpose: 'sale',
    type: 'Apartment',
    category: 'residential',
    location: 'syokimau',
    address: 'Syokimau, Nairobi',
    status: 'Ready to occupy',
    featured: false,
    ref: 'SYK-2R',
    intro: 'A finished two-bedroom apartment in Syokimau at KES 7.5M, ready to move into.',
    headline: ['Two bedrooms in Syokimau,', 'finished and waiting.'],
    about: [
      'A two-bedroom apartment in Syokimau, finished and ready to occupy rather than sold off-plan.',
      'Syokimau sits off Mombasa Road beside Gateway Mall, with the SGR station and the airport a short drive away.',
    ],
    price: { label: 'KES 7.5M', num: '7.5', unit: 'M', note: 'asking price' },
    beds: '2',
    facts: [['2', 'BR', 'bedrooms'], ['7.5', 'M', 'KES'], ['Ready', '', 'to occupy']],
    tenure: 'Sale', furnished: 'Unfurnished',
    features: ['Two bedrooms', 'Finished and ready to occupy', 'Beside Gateway Mall', 'Off Mombasa Road'],
    nearby: ['Gateway Mall — on the doorstep', 'Mombasa Road and the Expressway', 'Syokimau SGR station', 'JKIA — a short drive'],
    images: {
      cover: 'reel-lounge', portrait: 'reel-living-white-p',
      gallery: ['reel-living-white-g', 'reel-lounge-g'],
    },
    alt: {
      'reel-lounge': 'Lounge with a deep fabric sofa, a framed television wall and warm cove lighting',
      'reel-lounge-g': 'Lounge with a deep fabric sofa, a framed television wall and warm cove lighting',
      'reel-living-white-p': 'Open-plan living room and kitchen in white, with a ring pendant over the breakfast bar',
      'reel-living-white-g': 'Open-plan living room and kitchen in white, with a ring pendant over the breakfast bar',
    },
  },
  /* Their first letting, added 2026-12-09 at the user's instruction. The source is a TikTok
     reel of theirs whose overlay reads "syokimau 3beds 11M ksh | rent 90k/m 0725880133" — the
     rent is what is published here. The 11M beside it is left out on purpose: the overlay does
     not say whether it is the same unit's asking price or a second option, and a sale price is
     not something to guess at. IT HAS NO PHOTOGRAPHS OF ITS OWN: every reel still in the repo
     is already paired to a listing, so this one reuses the two already paired to Syokimau. The
     alt text describes what the photographs show and nothing claims they are this flat — ask
     the client for the unit's own pictures and swap them in. */
  {
    slug: 'syokimau-3-bed-let',
    kind: 'property',
    name: 'Syokimau — 3 Bed to let',
    purpose: 'rent',
    term: 'long',
    type: 'Apartment',
    category: 'residential',
    location: 'syokimau',
    address: 'Syokimau, Nairobi',
    status: 'To let',
    featured: false,
    ref: 'SYK-3L',
    intro: 'A three-bedroom apartment in Syokimau to let at KES 90,000 a month on a long-term lease.',
    headline: ['Three bedrooms in Syokimau,', 'to let.'],
    about: [
      'The lease is long term — a tenancy rather than a short stay.',
      'Syokimau sits off Mombasa Road beside Gateway Mall, with the SGR station and the airport a short drive away.',
    ],
    price: { label: 'KES 90K a month', num: '90', unit: 'K', note: 'a month' },
    beds: '3',
    facts: [['3', 'BR', 'bedrooms'], ['90', 'K', 'KES a month'], ['Long', '', 'term let']],
    tenure: 'Long term',
    features: ['Three bedrooms', 'Long-term lease', 'Beside Gateway Mall', 'Off Mombasa Road'],
    nearby: ['Gateway Mall — on the doorstep', 'Mombasa Road and the Expressway', 'Syokimau SGR station', 'JKIA — a short drive'],
    images: {
      cover: 'reel-living-white', portrait: 'reel-lounge-p',
      gallery: ['reel-lounge-g', 'reel-living-white-g'],
    },
    alt: {
      'reel-living-white': 'Open-plan living room and kitchen in white, with a ring pendant over the breakfast bar',
      'reel-living-white-g': 'Open-plan living room and kitchen in white, with a ring pendant over the breakfast bar',
      'reel-lounge-p': 'Lounge with a deep fabric sofa, a framed television wall and warm cove lighting',
      'reel-lounge-g': 'Lounge with a deep fabric sofa, a framed television wall and warm cove lighting',
    },
  },
  {
    slug: 'kileleshwa-1-bed-ready',
    kind: 'property',
    name: 'Kileleshwa — 1 Bed, ready to occupy',
    purpose: 'sale',
    type: 'Apartment',
    category: 'residential',
    location: 'kileleshwa',
    address: 'Kileleshwa, Nairobi',
    status: 'Ready to occupy',
    featured: false,
    ref: 'KIL-1R',
    intro: 'A finished one-bedroom apartment in Kileleshwa at KES 6M — the lowest entry price on our books.',
    headline: ['One bedroom in Kileleshwa,', 'six million.'],
    about: [
      'A one-bedroom apartment in Kileleshwa, finished and ready to occupy. At KES 6M it is the lowest entry price we are selling at.',
      'Kileleshwa runs on quiet streets between Westlands and Kilimani, a few minutes from either.',
    ],
    price: { label: 'KES 6M', num: '6', unit: 'M', note: 'asking price' },
    beds: '1',
    facts: [['1', 'BR', 'bedroom'], ['6', 'M', 'KES'], ['Ready', '', 'to occupy']],
    tenure: 'Sale', furnished: 'Unfurnished',
    features: ['One bedroom', 'Finished and ready to occupy', 'Quiet Kileleshwa street', 'Minutes from Westlands'],
    nearby: ['Westlands — minutes away', 'Kilimani and Yaya Centre', 'Schools and clinics in Kileleshwa', 'The Arboretum'],
    images: {
      cover: 'reel-garden-living', portrait: 'reel-garden-living-p',
      gallery: ['reel-garden-living-g', 'reel-dining-glass-g'],
    },
    alt: {
      'reel-garden-living': 'Living room with a pale sectional sofa and sliding doors open to a planted terrace',
      'reel-garden-living-p': 'Living room with a pale sectional sofa and sliding doors open to a planted terrace',
      'reel-garden-living-g': 'Living room with a pale sectional sofa and sliding doors open to a planted terrace',
      'reel-dining-glass-g': 'Dining area seen through sliding glass, with a stone feature wall and a linear pendant',
    },
  },
  {
    slug: 'kileleshwa-3-bed-sq-ready',
    kind: 'property',
    name: 'Kileleshwa — 3 Bed + SQ, ready to occupy',
    purpose: 'sale',
    type: 'Apartment',
    category: 'residential',
    location: 'kileleshwa',
    address: 'Kileleshwa, Nairobi',
    status: 'Ready to occupy',
    featured: false,
    ref: 'KIL-3R',
    intro: 'A finished three-bedroom apartment with a staff quarter in Kileleshwa, at KES 19.5M.',
    headline: ['Three bedrooms and a staff quarter,', 'ready now.'],
    about: [
      'Three bedrooms and a staff quarter in Kileleshwa, finished and ready to occupy.',
      'Kileleshwa runs on quiet streets between Westlands and Kilimani, a few minutes from either.',
    ],
    price: { label: 'KES 19.5M', num: '19.5', unit: 'M', note: 'asking price' },
    beds: '3',
    facts: [['3', 'BR', 'plus SQ'], ['19.5', 'M', 'KES'], ['Ready', '', 'to occupy']],
    tenure: 'Sale', furnished: 'Unfurnished',
    features: ['Three bedrooms plus a staff quarter', 'Finished and ready to occupy', 'Quiet Kileleshwa street', 'Minutes from Westlands'],
    nearby: ['Westlands — minutes away', 'Kilimani and Yaya Centre', 'Schools and clinics in Kileleshwa', 'The Arboretum'],
    images: {
      cover: 'reel-dining-glass', portrait: 'reel-garden-living-p',
      gallery: ['reel-garden-living-g', 'reel-dining-glass-g'],
    },
    alt: {
      'reel-dining-glass': 'Dining area seen through sliding glass, with a stone feature wall and a linear pendant',
      'reel-dining-glass-g': 'Dining area seen through sliding glass, with a stone feature wall and a linear pendant',
      'reel-garden-living-p': 'Living room with a pale sectional sofa and sliding doors open to a planted terrace',
      'reel-garden-living-g': 'Living room with a pale sectional sofa and sliding doors open to a planted terrace',
    },
  },
  {
    slug: 'kileleshwa-4-bed-sq-ready',
    kind: 'property',
    name: 'Kileleshwa — 4 Bed + SQ, ready to occupy',
    purpose: 'sale',
    type: 'Apartment',
    category: 'residential',
    location: 'kileleshwa',
    address: 'Kileleshwa, Nairobi',
    status: 'Ready to occupy',
    featured: false,
    ref: 'KIL-4R',
    intro: 'A finished four-bedroom apartment with a staff quarter in Kileleshwa, from KES 23M.',
    headline: ['Four bedrooms and a staff quarter,', 'from 23 million.'],
    about: [
      'Four bedrooms and a staff quarter in Kileleshwa, finished and ready to occupy, from KES 23M.',
      'Kileleshwa runs on quiet streets between Westlands and Kilimani, a few minutes from either.',
    ],
    price: { label: 'From KES 23M', num: '23', unit: 'M', note: 'from', from: true },
    beds: '4',
    facts: [['4', 'BR', 'plus SQ'], ['23', 'M', 'from KES'], ['Ready', '', 'to occupy']],
    tenure: 'Sale', furnished: 'Unfurnished',
    features: ['Four bedrooms plus a staff quarter', 'Finished and ready to occupy', 'Quiet Kileleshwa street', 'Minutes from Westlands'],
    nearby: ['Westlands — minutes away', 'Kilimani and Yaya Centre', 'Schools and clinics in Kileleshwa', 'The Arboretum'],
    images: {
      cover: 'reel-living-white', portrait: 'reel-dining-glass-p',
      gallery: ['reel-dining-glass-g', 'reel-lounge-g'],
    },
    alt: {
      'reel-living-white': 'Open-plan living room and kitchen in white, with a ring pendant over the breakfast bar',
      'reel-dining-glass-p': 'Dining area seen through sliding glass, with a stone feature wall and a linear pendant',
      'reel-dining-glass-g': 'Dining area seen through sliding glass, with a stone feature wall and a linear pendant',
      'reel-lounge-g': 'Lounge with a deep fabric sofa, a framed television wall and warm cove lighting',
    },
  },
];

/* ---------- the dashboard's edit layer ----------
   scripts/content.json is written by dashboard/server.mjs when the agency changes a price,
   a status or a set of photos. It is applied OVER the hand-authored listings above, so this
   file stays the readable source of record and the dashboard never has to rewrite JavaScript.
   A slug in `removed` is hidden from the site without being deleted here — put it back by
   taking it out of that list. Shallow merge per listing, which is what the dashboard edits:
   whole fields (price, status, images, alt, units), never half of one. */
const EDITS = (() => {
  try { return JSON.parse(readFileSync(new URL('./content.json', import.meta.url), 'utf8')); }
  catch { return { listings: {}, removed: [] }; }
})();

/* A listing created in the dashboard before it has a photograph is a DRAFT: the generator
   dereferences images.cover without guarding, and a card with no picture looks broken anyway.
   It stays in content.json and stays visible in the dashboard, marked as not yet on the site;
   it joins the site the moment a cover photo is set. */
const ready = (l) => !l.createdInDashboard || !!(l.images && l.images.cover);

/* He sometimes types the unit into the size box ("129 - 133 sqm"), and the page adds its own after
   it: five listings read "129 - 133 sqm m²", which was also too wide for a small phone (2026-12-31).
   The unit comes out of the figure, and the one he typed is the one believed. Only what is shown
   changes; what he typed stays in the dashboard. */
const SIZE_UNITS = [
  ['m²', /\s*(?:sq(?:uare)?\.?\s*m(?:et(?:er|re)s?|trs?)?|m2|m²)\.?(?![a-z])/gi],
  ['sqft', /\s*sq(?:uare)?\.?\s*(?:ft|feet|foot)\.?(?![a-z])/gi],
  ['acres', /\s*acres?(?![a-z])/gi],
];
export const bareSize = (l) => {
  const typed = String(l.area || '');
  const found = SIZE_UNITS.filter(([, re]) => typed.replace(re, '') !== typed);
  if (found.length !== 1) return l; // no unit, or two of them: his words stand
  const [areaUnit, re] = found[0];
  const area = typed.replace(re, '').replace(/\s*[-–]\s*/g, '–').trim();
  return { ...l, area, areaUnit, facts: (l.facts || []).map((f) => (f[0] === l.area ? [area, f[1], areaUnit] : f)) };
};

/* NEWEST FIRST (client's ask, 2026-12-23: "the latest listing appear 1st"). `added` is in the
   order he created them — both dashboards append — and everything created there is newer than
   every hand-authored listing, so newest-first is `added` reversed, then BASE_LISTINGS as they
   are. Every list on the site reads LISTINGS, so the order holds on every page; a sort that
   matters for its own reason (the price-ordered comparison tables) still sorts for itself.
   Same rule as `newestFirst()` in dashboard/core.mjs, which orders the dashboard's own list. */
export const LISTINGS = [...[...(EDITS.added || [])].reverse(), ...BASE_LISTINGS]
  .filter(ready)
  .filter((l) => !(EDITS.removed || []).includes(l.slug))
  .map((l) => {
    const e = (EDITS.listings || {})[l.slug];
    return e ? { ...l, ...e, alt: { ...l.alt, ...(e.alt || {}) } } : l;
  })
  /* A POSITION number from the dashboard puts a listing first (1, then 2…); everything without
     one follows, newest first. The sort is stable, so ties keep the newest-first order above.
     Same rule as `rankOf`/`byPosition` in dashboard/core.mjs — after the merge, because a
     hand-authored listing gets its number through the overrides. */
  .sort((a, b) => {
    const r = (l) => (Number.isInteger(l.position) && l.position > 0 ? l.position : Infinity);
    return r(a) === r(b) ? 0 : r(a) - r(b);
  })
  .map(bareSize);

/* ---------- helpers ---------- */
export const count = (loc) => LISTINGS.filter((l) => l.location === loc).length;
export const DEVELOPMENTS = LISTINGS.filter((l) => l.kind === 'development');
/* What the Developments page and menu show: every development, plus any property the agency
   ticked "Show under Developments" in the dashboard (2026-12-24). Every listing he creates is a
   property, because that is the form that takes a unit table, so without this nothing he adds
   could ever appear there. DEVELOPMENTS stays the kind-only list: payment plans, completion
   dates and floor-plan tables are read off it and a property has none of those. */
export const SHOWCASE = LISTINGS.filter((l) => l.kind === 'development' || l.inDevelopments);
export const PROPERTIES = LISTINGS.filter((l) => l.kind === 'property');

/* Page titles and descriptions for the hand-written pages (generated into their <head>). */
// the areas the firm has listings in, most listings first — for the page descriptions below
const LISTED_AREAS = (() => {
  const by = new Map();
  for (const l of LISTINGS) by.set(l.location, (by.get(l.location) || 0) + 1);
  const names = [...by.entries()].sort((a, b) => b[1] - a[1]).map(([k]) => LOCATIONS[k].label);
  return names.length > 1 ? `${names.slice(0, -1).join(', ')} and ${names[names.length - 1]}` : names.join('');
})();
export const PAGES = {
  /* The homepage is the page for "apartments for sale in Nairobi", the broadest phrase on the
     client's list (2026-12-20); the narrower ones have pages of their own (searchPage() in
     build-pages.mjs). These two descriptions used to promise houses, commercial space and land
     in Lavington, Upper Hill and Karen — none of which the firm has listed — so they now read
     their areas and counts off LISTINGS, like every other figure on the site. */
  'index.html': { title: `Apartments for Sale in Nairobi | ${BRAND.name}`, description: `Apartments for sale in Nairobi: ${LISTINGS.length} listings in ${LISTED_AREAS}, from new developments to homes ready to occupy, plus apartments to let. Book a viewing with ${BRAND.name}.`, image: 'ivy-living' },
  'properties.html': { title: `Apartments for Sale and to Let in Nairobi | ${BRAND.name}`, description: `Search ${LISTINGS.length} apartments and developments for sale and to let in ${LISTED_AREAS}. Prices, floor areas and photographs, with viewings booked on WhatsApp.`, image: 'ivy-bedroom-balcony' },
  'developments.html': { title: `New Developments in Nairobi | ${BRAND.name}`, description: `New apartments in and around Nairobi: layouts, unit availability, floor plans, amenities and prices, with viewings booked online or over WhatsApp.`, image: 'ivy-dining' },
  'contact.html': { title: `Contact & Book a Viewing | ${BRAND.name}`, description: `Call, WhatsApp or email ${BRAND.name} to book a viewing, ask about a property, or sell, let or manage your property in Nairobi.`, image: 'ivy-balcony' },
};
