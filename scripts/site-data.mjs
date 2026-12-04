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
   not published something (office address, opening hours, a payment plan, construction
   milestones), this file leaves it out rather than filling it in.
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
  // TODO before launch: point this at the live domain. Canonical URLs, share images, structured
  // data and sitemap.xml are all built from it.
  siteUrl: 'https://www.evolvepearlestates.co.ke',
  office: ['Nairobi, Kenya'],
  hours: ['Monday to Friday, 8:30 to 17:30', 'Saturday, 9:00 to 13:00'],
  social: {
    facebook: 'https://www.facebook.com/people/Evolve-Pearl-Estates/61594471690172/',
  },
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
export const THEME = {
  primary: '#16161A',       // nav, buttons, surfaces            (tailwind: forest)
  primaryDeep: '#0F0F12',   // footer, dark sections             (deep)
  primaryDarkest: '#08080A',// hero scrims                       (darkest)
  primaryHover: '#33322C',  // nav links on white
  ink: '#1A1813',           // body text
  muted: '#595245',         // secondary text                    (sage)
  accent: '#C3A456',        // rules, icons, accents on dark     (gold)
  accentText: '#6F5A1C',    // accent as text on light grounds   (goldtext)
  accentLight: '#E8DCA8',   // champagne, sampled from the logo  (lightGold)
  accentHover: '#D4B872',   // gold button hover
  accentWash: '#F6F1E2',    // accent tint ground                (goldsoft)
  ground: '#F0EDE5',        // pale section ground               (limestone)
  paper: '#FBF9F5',         // page base — pearl                 (paper)
  line: '#E3DDD0',          // hairlines                         (line)
  cool: '#B2C3A6',          // olive, dark grounds only          (clay)
  coolText: '#4A5B41',      // olive as text on light            (claydeep)
  coolWash: '#EEF1E9',      // pale card ground                  (claysoft)
  /* literals the design uses outside the roles above — carried through the same rewrite */
  eyebrow: '#585243',
  buildCap: '#3A352A',
  hint: '#5F5849',
  readonlyBg: '#F1EEE7',
  rule1: '#EAE5DA',
  rule2: '#DCD5C7',
  rule3: '#C2BAA8',
  greyDecor: '#A8A194',
  goldTint: '#EADFBC',
  rule4: '#EAE7DF',
  rule5: '#E8E3D8',
  goldMid: '#D9BE75',
  rule6: '#D9D2C4',
  goldSoftHover: '#D3C7A4',
  rule7: '#D1C9B8',
  goldHoverTint: '#E5D7AC',
};

/* ---------- 3. LOCATIONS ---------- */
export const REGIONS = { nairobi: 'Nairobi' };
export const LOCATIONS = {
  westlands: { label: 'Westlands', region: 'nairobi', city: 'Nairobi', blurb: 'Nairobi’s business and dining district, ten minutes from the CBD.' },
  kilimani: { label: 'Kilimani', region: 'nairobi', city: 'Nairobi', blurb: 'Leafy, central and close to Yaya Centre and the Arboretum.' },
  lavington: { label: 'Lavington', region: 'nairobi', city: 'Nairobi', blurb: 'Quiet residential roads, gardens and some of the city’s best schools.' },
  kileleshwa: { label: 'Kileleshwa', region: 'nairobi', city: 'Nairobi', blurb: 'Apartment living on quiet streets between Westlands and Kilimani.' },
  'upper-hill': { label: 'Upper Hill', region: 'nairobi', city: 'Nairobi', blurb: 'Head offices, hospitals and Grade A commercial space.' },
  karen: { label: 'Karen', region: 'nairobi', city: 'Nairobi', blurb: 'Large plots, mature gardens and houses on the edge of the city.' },
};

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
export const LISTINGS = [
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
];

/* ---------- helpers ---------- */
export const count = (loc) => LISTINGS.filter((l) => l.location === loc).length;
export const DEVELOPMENTS = LISTINGS.filter((l) => l.kind === 'development');
export const PROPERTIES = LISTINGS.filter((l) => l.kind === 'property');

/* Page titles and descriptions for the hand-written pages (generated into their <head>). */
export const PAGES = {
  'index.html': { title: `${BRAND.name} — Property for Sale and Rent in Nairobi`, description: `Apartments, houses, commercial space and new developments for sale and to let in and around Nairobi. Residential and commercial sales, rentals and property management. Book a viewing with ${BRAND.name}.`, image: 'ivy-living' },
  'properties.html': { title: `Property for Sale and to Rent in Nairobi | ${BRAND.name}`, description: `Search apartments, houses, commercial space and land for sale and to let in Westlands, Kilimani, Lavington, Kileleshwa, Upper Hill and Karen. Prices, photographs and viewings online.`, image: 'ivy-bedroom-balcony' },
  'developments.html': { title: `New Developments in Nairobi | ${BRAND.name}`, description: `New apartments in and around Nairobi: layouts, unit availability, floor plans, amenities and prices, with viewings booked online or over WhatsApp.`, image: 'ivy-dining' },
  'contact.html': { title: `Contact & Book a Viewing | ${BRAND.name}`, description: `Call, WhatsApp or email ${BRAND.name} to book a viewing, ask about a property, or sell, let or manage your property in Nairobi.`, image: 'ivy-balcony' },
};
