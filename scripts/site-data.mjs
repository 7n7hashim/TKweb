/* ============================================================================================
   SITE DATA — Kivwau Realtors (Machakos Junction, Kyumvi). A PITCH build, shown on localhost.

   Real, from the firm: name, logo, tagline, brand colours, phone / WhatsApp, office location, and
   the three services (sales, rentals, property management).
   ILLUSTRATIVE: every listing, price, figure and photograph. The firm has not supplied stock, so
   BRAND.disclaimer says so on every page. Replace all of LISTINGS before this goes live.

   After editing:  node scripts/build-pages.mjs  (then rebuild Tailwind — see CLAUDE.md)
   ============================================================================================ */

/* ---------- 1. BRAND ---------- */
export const BRAND = {
  name: 'Kivwau Realtors',
  descriptor: 'With you all the way',             // their tagline, under the name as in their logo
  logo: null,                                     // null = the traced mark + the name set in type
  logoSize: [200, 80],
  mark: 'brand_assets/mark.svg',                  // for dark grounds (footer)
  markInk: 'brand_assets/mark-ink.svg',           // for the white brand plate in the header
  tagline: 'With you all the way.',
  summary: 'Property sales, rentals and property management from Machakos Junction, Kyumvi.',
  services: ['Sales', 'Rentals', 'Management'],
  phone: '0714 544 338',
  phoneTel: '+254714544338',
  whatsapp: '254714544338',                       // digits only, country code first
  email: null,                                    // none supplied; every email line is left out
  siteUrl: 'https://kivwau-realtors-demo.vercel.app', // set to their domain before launch
  noindex: true,                                  // a pitch: keep it out of search engines
  office: ['Machakos Junction, Kyumvi', 'Behind TotalEnergies'],
  mapUrl: 'https://www.google.com/maps/search/?api=1&query=TotalEnergies+Machakos+Junction+Kyumvi+Kenya',
  hours: ['Call ahead and we will be there to meet you.'],
  // Their exact page addresses were not supplied, so these open a search for the name rather than
  // guess at a handle. Replace with the real page links.
  social: {
    facebook: 'https://www.facebook.com/search/top?q=Kivwau%20Realtors',
    instagram: 'https://www.instagram.com/explore/search/keyword/?q=kivwau%20realtors',
  },
  currency: 'KES',
  disclaimer: 'Listings, prices and photographs shown are illustrative.',
};

export const waLink = (text) => `https://wa.me/${BRAND.whatsapp}?text=${encodeURIComponent(text)}`;

/* ---------- 2. THEME ----------
   The palette every page uses. `primary` is the dark brand colour (nav, buttons, dark grounds),
   `accent` the bright one (rules, icons, accents on dark). The other values are the shades the
   design needs around them — keep their roles, change their values. scripts/apply-theme.mjs
   rewrites every stylesheet, page and script from the last applied palette to this one;
   scripts/check-contrast.mjs then proves the text pairs still read. */
export const THEME = {
  primary: '#0B2265',       // navy                              (tailwind: forest)
  primaryDeep: '#071746',   // footer, dark sections             (deep)
  primaryDarkest: '#040D2B',// hero scrims                       (darkest)
  primaryHover: '#1B3070',  // nav links on white
  ink: '#0D1738',           // body text
  muted: '#4D5777',         // secondary text                    (sage)
  accent: '#FFDD00',        // canary yellow, dark grounds only  (gold)
  accentText: '#0A46B8',    // the logo's blue: emphasis on light, where yellow cannot be read (goldtext)
  accentLight: '#FFE95C',   // accent text on dark grounds
  accentHover: '#FFE638',   // yellow button hover
  accentWash: '#FFF9D1',    // accent tint ground                (goldsoft)
  ground: '#EDF2FC',        // pale section ground               (limestone)
  paper: '#FAFBFF',         // page base                         (paper)
  line: '#DAE2F3',          // hairlines                         (line)
  cool: '#6FD3EA',          // the tagline's teal, dark grounds  (clay)
  coolText: '#08687F',      // teal as text on light             (claydeep)
  coolWash: '#E5F5FA',      // pale teal ground                  (claysoft)
};

/* ---------- 3. LOCATIONS ---------- */
export const REGIONS = { machakos: 'Machakos County', makueni: 'Makueni County' };
export const LOCATIONS = {
  kyumvi: { label: 'Kyumvi', region: 'machakos', city: 'Machakos', blurb: 'Machakos Junction, where the road to Machakos leaves Mombasa Road. Our office is here.' },
  'machakos-town': { label: 'Machakos Town', region: 'machakos', city: 'Machakos', blurb: 'The county town, below the Iveti Hills.' },
  'athi-river': { label: 'Athi River', region: 'machakos', city: 'Machakos', blurb: 'Housing estates and industry along Mombasa Road.' },
  syokimau: { label: 'Syokimau', region: 'machakos', city: 'Machakos', blurb: 'Close to Nairobi, with the railway terminus on its doorstep.' },
  malili: { label: 'Malili', region: 'makueni', city: 'Makueni', blurb: 'Open land beside Konza Technopolis, on Mombasa Road.' },
};

/* ---------- 4. DESKS ----------
   The firm has named no staff, so the team pages are its desks rather than invented people.
   To add a real person: name, title, photo (a square headshot path). */
export const AGENTS = [
  {
    slug: 'homes-desk', name: 'Homes desk', title: 'Houses and apartments for sale', icon: 'home',
    focus: ['Houses', 'Apartments', 'New developments'],
    areas: ['kyumvi', 'machakos-town', 'athi-river', 'syokimau'], photo: null,
    bio: ['For anyone buying or selling a home, from Syokimau to Machakos Town.', 'Tell us your budget and how many bedrooms you need. We arrange the viewings, come with you, and stay with you through the offer and the paperwork.'],
  },
  {
    slug: 'land-desk', name: 'Land desk', title: 'Plots and acreage', icon: 'area',
    focus: ['Residential plots', 'Acreage'],
    areas: ['kyumvi', 'malili'], photo: null,
    bio: ['For plots to build on and larger pieces of land around Kyumvi and Malili.', 'We take you to the site, show you the beacons and go through the title search with you before you pay anything.'],
  },
  {
    slug: 'rentals-desk', name: 'Rentals desk', title: 'Rentals and property management', icon: 'key',
    focus: ['Homes to let', 'Business space', 'Property management'],
    areas: ['athi-river', 'syokimau', 'kyumvi'], photo: null,
    bio: ['For tenants looking for a place, and for owners who want theirs looked after.', 'We find the tenant, prepare the lease, collect the rent and deal with repairs.'],
  },
];

/* ---------- 5. LISTINGS ----------
   kind      'development' (a project with units, floor plans and a build schedule) or
             'property' (one home, plot or space)
   purpose   'sale' | 'rent'
   type      what it is, as a buyer would say it ('Apartments', 'Villa', 'Office space', 'Land' …)
   status    the badge: 'Off-plan', 'Under construction', 'Completing 2027', 'For sale', 'To let'
   price     { label: shown on cards, num + unit + note: the spec strip, from: true = "from" }
   facts     the card's three figures; `spec` (optional) overrides the strip on the listing page
   images    names from brand_assets/optimized/manifest.json — cover (3:2), portrait (4:5),
             gallery (each a `-g` crop); `alt` describes what the photo shows
   plan      on a unit: a floor-plan key from scripts/floor-plans.mjs */
export const LISTINGS = [
  {
    slug: "kyumvi-gardens",
    kind: "development",
    name: "Kyumvi Gardens",
    purpose: "sale",
    type: "Villas",
    category: "residential",
    location: "kyumvi",
    address: "Machakos Junction, Kyumvi",
    status: "Under construction",
    featured: true,
    agent: "homes-desk",
    ref: "KVW-01",
    intro: "Three- and four-bedroom homes in a gated estate at Machakos Junction, each on its own plot with a garden.",
    headline: [
      "A garden of your own,",
      "just off Mombasa Road."
    ],
    about: [
      "Every home stands on its own plot, with an open living and dining room downstairs, a fitted kitchen and a garden behind. The four-bedroom homes add a DSQ.",
      "The estate has one gated entrance, paved internal roads and a shared green for children to play on."
    ],
    price: {
      label: "From KES 11.5M",
      num: "11.5",
      unit: "M",
      note: "from",
      from: true
    },
    beds: "3–4",
    baths: "3–4",
    area: "1,800–2,400",
    areaUnit: "sq ft",
    facts: [
      [
        "3–4",
        "BR",
        "bedrooms"
      ],
      [
        "3–4",
        "",
        "bathrooms"
      ],
      [
        "1,800",
        "",
        "sq ft and up"
      ]
    ],
    units: [
      {
        name: "3-bedroom home",
        detail: "Main bedroom en suite, garden",
        beds: 3,
        baths: 3,
        size: "1,800 sq ft",
        sizeAlt: "167 m²",
        price: "KES 11.5M",
        available: 9,
        total: 20,
        plan: "3br"
      },
      {
        name: "4-bedroom home + DSQ",
        detail: "All en suite, garden",
        beds: 4,
        baths: 4,
        size: "2,400 sq ft",
        sizeAlt: "223 m²",
        price: "KES 15.8M",
        available: 5,
        total: 12,
        plan: "villa"
      }
    ],
    construction: {
      percent: 55,
      stage: "First homes roofed, second row under way",
      completion: "Q4 2027",
      milestones: [
        [
          "Groundbreaking",
          "March 2026",
          "done"
        ],
        [
          "Roads and services",
          "July 2026",
          "done"
        ],
        [
          "First homes",
          "Under way",
          "now"
        ],
        [
          "Finishes and landscaping",
          "2027",
          ""
        ],
        [
          "Handover",
          "Q4 2027",
          ""
        ]
      ]
    },
    highlights: [
      "Own plot and garden",
      "Gated estate",
      "Just off Mombasa Road"
    ],
    amenities: [
      "Gated entrance with guards",
      "Paved internal roads",
      "Shared green and play area",
      "Borehole and water storage",
      "Solar street lighting",
      "Two parking bays per home"
    ],
    payment: [
      [
        "20%",
        "Deposit",
        "on signing"
      ],
      [
        "70%",
        "Instalments",
        "over the build"
      ],
      [
        "10%",
        "Balance",
        "at handover"
      ]
    ],
    paymentNote: "",
    nearby: [
      "Mombasa Road",
      "Machakos Road",
      "Shops and fuel at Machakos Junction",
      "Machakos Town"
    ],
    images: {
      cover: "cove-dusk",
      portrait: "ocean-villa-p",
      hero: "cove-dusk-hero",
      gallery: [
        "riverside-dining-g",
        "parkside-kitchen-g",
        "azure-bedroom-g"
      ]
    },
    alt: {
      "cove-dusk": "White house at dusk with its terrace and living room lit up beside a pool",
      "cove-dusk-hero": "White house at dusk with its terrace and glass-walled living room lit up beside a long pool",
      "ocean-villa-p": "White contemporary house with a garden",
      "riverside-dining-g": "Open-plan dining area with a glass staircase and tall windows",
      "parkside-kitchen-g": "Large kitchen with a grey island and three pendant lights",
      "azure-bedroom-g": "Bright bedroom with fitted wardrobes"
    }
  },
  {
    slug: "athi-heights",
    kind: "development",
    name: "Athi Heights",
    purpose: "sale",
    type: "Apartments",
    category: "residential",
    location: "athi-river",
    address: "Off Mombasa Road, Athi River",
    status: "Off-plan",
    featured: true,
    agent: "homes-desk",
    ref: "KVW-02",
    intro: "One-, two- and three-bedroom apartments off Mombasa Road in Athi River, priced for first-time buyers and paid for in stages.",
    headline: [
      "Your first home,",
      "paid for in stages."
    ],
    about: [
      "Each apartment has a balcony, a fitted kitchen and built-in wardrobes. In the two- and three-bedroom homes the main bedroom is en suite.",
      "Lifts, backup power and a borehole serve the whole building, and every home has a parking bay."
    ],
    price: {
      label: "From KES 3.9M",
      num: "3.9",
      unit: "M",
      note: "from",
      from: true
    },
    beds: "1–3",
    baths: "1–2",
    area: "520–1,150",
    areaUnit: "sq ft",
    facts: [
      [
        "1–3",
        "BR",
        "bedrooms"
      ],
      [
        "1–2",
        "",
        "bathrooms"
      ],
      [
        "520",
        "",
        "sq ft and up"
      ]
    ],
    units: [
      {
        name: "1 bedroom",
        detail: "Balcony",
        beds: 1,
        baths: 1,
        size: "520 sq ft",
        sizeAlt: "48 m²",
        price: "KES 3.9M",
        available: 16,
        total: 40,
        plan: "1br"
      },
      {
        name: "2 bedrooms",
        detail: "Main en suite, balcony",
        beds: 2,
        baths: 2,
        size: "820 sq ft",
        sizeAlt: "76 m²",
        price: "KES 5.9M",
        available: 21,
        total: 48,
        plan: "2br"
      },
      {
        name: "3 bedrooms",
        detail: "Main en suite, balcony",
        beds: 3,
        baths: 2,
        size: "1,150 sq ft",
        sizeAlt: "107 m²",
        price: "KES 8.2M",
        available: 8,
        total: 24,
        plan: "3br"
      }
    ],
    construction: {
      percent: 20,
      stage: "Foundations complete, frame going up",
      completion: "Q2 2028",
      milestones: [
        [
          "Groundbreaking",
          "June 2026",
          "done"
        ],
        [
          "Foundations",
          "November 2026",
          "done"
        ],
        [
          "Structure",
          "Under way",
          "now"
        ],
        [
          "Finishes",
          "2027",
          ""
        ],
        [
          "Handover",
          "Q2 2028",
          ""
        ]
      ]
    },
    highlights: [
      "One bedroom from KES 3.9M",
      "A balcony for every home",
      "Off Mombasa Road"
    ],
    amenities: [
      "Two lifts",
      "Backup generator",
      "Borehole and water storage",
      "Children’s play area",
      "CCTV and guards",
      "One parking bay per home"
    ],
    payment: [
      [
        "10%",
        "Deposit",
        "on signing"
      ],
      [
        "80%",
        "Instalments",
        "over the build"
      ],
      [
        "10%",
        "Balance",
        "at handover"
      ]
    ],
    paymentNote: "",
    nearby: [
      "Mombasa Road",
      "Nairobi Expressway",
      "Athi River town",
      "Daystar University"
    ],
    images: {
      cover: "azure-tower",
      portrait: "grand-tower-p",
      gallery: [
        "azure-living-g",
        "azure-kitchen-g",
        "linden-bedroom-g"
      ]
    },
    alt: {
      "azure-tower": "White apartment building with deep stepped balconies against a blue sky",
      "grand-tower-p": "Residential tower with balconies against a blue sky",
      "azure-living-g": "Open-plan living room with a cream sofa, dining table and kitchen beyond",
      "azure-kitchen-g": "Dark timber kitchen with a breakfast bar and green stools",
      "linden-bedroom-g": "Bedroom with grey linen and a bedside lamp"
    }
  },
  {
    slug: "syokimau-court",
    kind: "development",
    name: "Syokimau Court",
    purpose: "sale",
    type: "Apartments",
    category: "residential",
    location: "syokimau",
    address: "Syokimau, off Mombasa Road",
    status: "Completing 2027",
    featured: true,
    agent: "homes-desk",
    ref: "KVW-03",
    intro: "Two- and three-bedroom apartments in Syokimau, close to the railway terminus. The building is nearly finished, with handover in the first quarter of 2027.",
    headline: [
      "Nearly finished,",
      "and close to the city."
    ],
    about: [
      "The two-bedroom homes have an en suite main bedroom; the three-bedroom homes add a DSQ. All have a balcony and a fitted kitchen.",
      "The structure is complete, so you can walk through the show apartment and see the finishes before you sign."
    ],
    price: {
      label: "From KES 7.2M",
      num: "7.2",
      unit: "M",
      note: "from",
      from: true
    },
    beds: "2–3",
    baths: "2–3",
    area: "900–1,350",
    areaUnit: "sq ft",
    facts: [
      [
        "2–3",
        "BR",
        "bedrooms"
      ],
      [
        "2–3",
        "",
        "bathrooms"
      ],
      [
        "900",
        "",
        "sq ft and up"
      ]
    ],
    units: [
      {
        name: "2 bedrooms",
        detail: "Main en suite, balcony",
        beds: 2,
        baths: 2,
        size: "900 sq ft",
        sizeAlt: "84 m²",
        price: "KES 7.2M",
        available: 4,
        total: 32,
        plan: "2br"
      },
      {
        name: "3 bedrooms + DSQ",
        detail: "Main en suite, balcony",
        beds: 3,
        baths: 3,
        size: "1,350 sq ft",
        sizeAlt: "125 m²",
        price: "KES 10.4M",
        available: 3,
        total: 24,
        plan: "3br"
      }
    ],
    construction: {
      percent: 90,
      stage: "Finishes and landscaping",
      completion: "Q1 2027",
      milestones: [
        [
          "Groundbreaking",
          "January 2025",
          "done"
        ],
        [
          "Structure",
          "December 2025",
          "done"
        ],
        [
          "Services and facade",
          "July 2026",
          "done"
        ],
        [
          "Finishes",
          "Under way",
          "now"
        ],
        [
          "Handover",
          "Q1 2027",
          ""
        ]
      ]
    },
    highlights: [
      "Show apartment open",
      "Handover from Q1 2027",
      "Near the railway terminus"
    ],
    amenities: [
      "Lifts",
      "Gym",
      "Children’s play area",
      "Backup generator",
      "Borehole",
      "CCTV and controlled access"
    ],
    payment: [
      [
        "30%",
        "Deposit",
        "on signing"
      ],
      [
        "70%",
        "Balance",
        "at handover"
      ]
    ],
    paymentNote: "",
    nearby: [
      "Syokimau railway station",
      "Nairobi Terminus",
      "Nairobi Expressway",
      "Jomo Kenyatta International Airport"
    ],
    images: {
      cover: "parkside-block",
      portrait: "parkside-p",
      gallery: [
        "parkside-living-g",
        "linden-kitchen-g",
        "parkside-bedroom-g"
      ]
    },
    alt: {
      "parkside-block": "White apartment building rising behind mature trees",
      "parkside-p": "Apartment building with a brick and timber top floor under a pale sky",
      "parkside-living-g": "Open living room with a white sofa and timber feature wall",
      "linden-kitchen-g": "White kitchen with steel appliances and black bar stools",
      "parkside-bedroom-g": "Bedroom with a blue feature wall and a woven pendant light"
    }
  },
  {
    slug: "kyumvi-plots",
    kind: "property",
    name: "Kyumvi eighth-acre plots",
    purpose: "sale",
    type: "Land",
    category: "land",
    location: "kyumvi",
    address: "Near Machakos Junction, Kyumvi",
    status: "For sale",
    featured: true,
    agent: "land-desk",
    ref: "KVW-11",
    intro: "Level 50 by 100 plots near Machakos Junction, beaconed and ready to build on.",
    headline: [
      "Fifty by a hundred,",
      "ready to build on."
    ],
    about: [
      "Each plot measures 50 by 100 feet and has its beacons in place. The access road is graded, and power runs along it.",
      "Buy one, or two side by side for a larger compound. We take you to the site and go through the title search with you."
    ],
    price: {
      label: "KES 950K per plot",
      num: "950",
      unit: "K",
      note: "per plot"
    },
    area: "50 × 100",
    areaUnit: "ft",
    facts: [
      [
        "50 × 100",
        "",
        "feet"
      ],
      [
        "⅛",
        "",
        "acre each"
      ]
    ],
    spec: [
      [
        "50 × 100",
        "",
        "feet, level"
      ],
      [
        "⅛",
        "",
        "acre each"
      ]
    ],
    plot: "50 × 100 ft",
    tenure: "Freehold",
    year: "Available now",
    furnished: null,
    features: [
      "Level ground",
      "Beacons in place",
      "Freehold title",
      "Graded access road",
      "Power along the road",
      "Site visits arranged"
    ],
    nearby: [
      "Machakos Junction",
      "Mombasa Road",
      "Machakos Road",
      "Shops and fuel at the junction"
    ],
    images: {
      cover: "land-palms",
      portrait: "land-palms-p",
      gallery: [
        "land-palms-g",
        "land-aerial-g"
      ]
    },
    alt: {
      "land-palms": "Open, level green land edged by trees",
      "land-palms-p": "Open green land edged by trees",
      "land-palms-g": "Open, level green land edged by trees",
      "land-aerial-g": "Grassland from above, crossed by a footpath"
    }
  },
  {
    slug: "machakos-town-house",
    kind: "property",
    name: "Five-bedroom house, Machakos",
    purpose: "sale",
    type: "House",
    category: "residential",
    location: "machakos-town",
    address: "Machakos Town",
    status: "For sale",
    featured: true,
    agent: "homes-desk",
    ref: "KVW-12",
    intro: "A five-bedroom family house on half an acre in Machakos Town, with a pool, a lawn and space for four cars.",
    headline: [
      "Room for everyone,",
      "on half an acre."
    ],
    about: [
      "The living room rises through two floors and opens onto the terrace. There is a guest bedroom downstairs and four more above, all en suite.",
      "The house is finished and vacant, with a walled garden, a DSQ and a borehole."
    ],
    price: {
      label: "KES 32M",
      num: "32",
      unit: "M",
      note: "asking price"
    },
    beds: "5",
    baths: "5",
    area: "4,200",
    areaUnit: "sq ft",
    facts: [
      [
        "5",
        "BR",
        "bedrooms"
      ],
      [
        "5",
        "",
        "bathrooms"
      ],
      [
        "4,200",
        "",
        "sq ft"
      ]
    ],
    plot: "0.5 acres",
    tenure: "Freehold",
    year: "Vacant",
    furnished: "Unfurnished",
    features: [
      "Pool and terrace",
      "Double-height living room",
      "Five en suite bedrooms",
      "Walled garden",
      "DSQ",
      "Borehole",
      "Parking for four cars"
    ],
    nearby: [
      "Machakos Town centre",
      "Machakos People’s Park",
      "Machakos University",
      "Iveti Hills"
    ],
    images: {
      cover: "ocean-villa",
      portrait: "ocean-villa-p",
      gallery: [
        "ocean-living-g",
        "palm-bedroom-g",
        "ocean-bath-g"
      ]
    },
    alt: {
      "ocean-villa": "White contemporary house with a pool and lawn under a clear sky",
      "ocean-villa-p": "White contemporary house beside its pool",
      "ocean-living-g": "Bright double-height living room with a fireplace",
      "palm-bedroom-g": "Bedroom with an upholstered headboard and a padded bench",
      "ocean-bath-g": "Marble bathroom with twin basins and round mirrors"
    }
  },
  {
    slug: "syokimau-family-house",
    kind: "property",
    name: "Four-bedroom house, Syokimau",
    purpose: "rent",
    type: "House",
    category: "residential",
    location: "syokimau",
    address: "Gated estate, Syokimau",
    status: "To let",
    featured: true,
    agent: "rentals-desk",
    ref: "KVW-13",
    intro: "A four-bedroom house to let in a gated Syokimau estate, with a lawn under a mature tree.",
    headline: [
      "A lawn, a tree,",
      "and four bedrooms."
    ],
    about: [
      "The living room opens onto the garden through sliding glass doors. Upstairs are four bedrooms, two of them en suite, and a family room.",
      "We manage the house for the owner, so rent, repairs and questions all come to one number."
    ],
    price: {
      label: "KES 95K / month",
      num: "95",
      unit: "K",
      note: "per month"
    },
    beds: "4",
    baths: "3",
    area: "2,300",
    areaUnit: "sq ft",
    facts: [
      [
        "4",
        "BR",
        "bedrooms"
      ],
      [
        "3",
        "",
        "bathrooms"
      ],
      [
        "2,300",
        "",
        "sq ft"
      ]
    ],
    tenure: "12-month lease",
    year: "Available now",
    furnished: "Unfurnished",
    features: [
      "Private garden",
      "Four bedrooms, two en suite",
      "Upstairs family room",
      "DSQ",
      "Borehole water",
      "Gated estate with guards",
      "Parking for two cars"
    ],
    nearby: [
      "Syokimau railway station",
      "Mombasa Road",
      "Nairobi Expressway",
      "Jomo Kenyatta International Airport"
    ],
    images: {
      cover: "palm-house",
      portrait: "palm-house-p",
      gallery: [
        "palm-garden-g",
        "palm-living-g",
        "riverside-bedroom-g"
      ]
    },
    alt: {
      "palm-house": "Timber and dark-clad modern house lit at dusk around a lawn and a large tree",
      "palm-house-p": "Modern house lit at dusk beneath a large tree",
      "palm-garden-g": "Modern house with timber cladding and a lawn under a mature tree",
      "palm-living-g": "Living room with a grey sofa and leather pouffes",
      "riverside-bedroom-g": "Bedroom suite with fitted wardrobes and a seating area"
    }
  },
  {
    slug: "malili-acreage",
    kind: "property",
    name: "Ten acres, Malili",
    purpose: "sale",
    type: "Land",
    category: "land",
    location: "malili",
    address: "Off Mombasa Road, Malili",
    status: "For sale",
    featured: true,
    agent: "land-desk",
    ref: "KVW-14",
    intro: "Ten acres near Konza Technopolis, sold whole or in blocks of two and a half acres.",
    headline: [
      "Ten acres,",
      "or a quarter of it."
    ],
    about: [
      "The land is gently sloping, with access from a murram road off Mombasa Road. It suits farming now and building later.",
      "The price is per acre. We walk the boundary with you and go through the title search before any deposit."
    ],
    price: {
      label: "KES 2.8M per acre",
      num: "2.8",
      unit: "M",
      note: "per acre"
    },
    area: "10",
    areaUnit: "acres",
    facts: [
      [
        "10",
        "",
        "acres"
      ],
      [
        "2.5",
        "",
        "acre blocks"
      ]
    ],
    spec: [
      [
        "10",
        "",
        "acres in all"
      ],
      [
        "2.5",
        "",
        "acre blocks"
      ]
    ],
    plot: "10 acres",
    tenure: "Freehold",
    year: "Available now",
    furnished: null,
    features: [
      "Sold whole or in 2.5-acre blocks",
      "Freehold title",
      "Murram access road",
      "Gently sloping ground",
      "Site visits arranged"
    ],
    nearby: [
      "Konza Technopolis",
      "Mombasa Road",
      "Malili town"
    ],
    images: {
      cover: "land-forest",
      gallery: [
        "land-forest-g",
        "land-aerial-g"
      ]
    },
    alt: {
      "land-forest": "Wide view over trees and open farmland at dawn",
      "land-forest-g": "Trees and open clearings from above at dawn",
      "land-aerial-g": "Grassland from above, crossed by a footpath"
    }
  },
  {
    slug: "athi-river-apartment",
    kind: "property",
    name: "Two-bedroom apartment, Athi River",
    purpose: "rent",
    type: "Apartment",
    category: "residential",
    location: "athi-river",
    address: "Athi River, off Mombasa Road",
    status: "To let",
    featured: true,
    agent: "rentals-desk",
    ref: "KVW-15",
    intro: "A two-bedroom apartment to let in a garden block in Athi River, ready to move into.",
    headline: [
      "Two bedrooms,",
      "ready now."
    ],
    about: [
      "An open living and dining room leads to a balcony over the gardens. The kitchen is fitted and both bedrooms have built-in wardrobes.",
      "The rent includes the service charge and one parking bay."
    ],
    price: {
      label: "KES 35K / month",
      num: "35",
      unit: "K",
      note: "per month"
    },
    beds: "2",
    baths: "2",
    area: "850",
    areaUnit: "sq ft",
    facts: [
      [
        "2",
        "BR",
        "bedrooms"
      ],
      [
        "2",
        "",
        "bathrooms"
      ],
      [
        "850",
        "",
        "sq ft"
      ]
    ],
    tenure: "12-month lease",
    year: "Available now",
    furnished: "Unfurnished",
    features: [
      "Balcony over the gardens",
      "Main bedroom en suite",
      "Fitted kitchen",
      "Service charge included",
      "One parking bay",
      "Borehole water"
    ],
    nearby: [
      "Mombasa Road",
      "Athi River town",
      "Daystar University"
    ],
    images: {
      cover: "linden-block",
      portrait: "linden-living-p",
      gallery: [
        "linden-living-g",
        "linden-kitchen-g",
        "linden-bedroom-g"
      ]
    },
    alt: {
      "linden-block": "Cream apartment block among flowering gardens",
      "linden-living-p": "Bright living room with a red armchair and tall windows",
      "linden-living-g": "Bright open-plan living and dining room with a red armchair",
      "linden-kitchen-g": "White kitchen with steel appliances and black bar stools",
      "linden-bedroom-g": "Bedroom with grey linen and a bedside lamp"
    }
  },
  {
    slug: "junction-business-space",
    kind: "property",
    name: "Junction business space",
    purpose: "rent",
    type: "Office space",
    category: "commercial",
    location: "kyumvi",
    address: "Machakos Junction, Kyumvi",
    status: "To let",
    featured: true,
    agent: "rentals-desk",
    ref: "KVW-16",
    intro: "Offices and showrooms to let at Machakos Junction, from 400 sq ft to a full floor of 3,000 sq ft.",
    headline: [
      "Business space,",
      "right at the junction."
    ],
    about: [
      "Take a single room or a whole floor. The space is open plan, with large windows, and can be partitioned to suit.",
      "Parking is at the door and backup power covers the building."
    ],
    price: {
      label: "KES 60 / sq ft / month",
      num: "60",
      unit: "",
      pre: "KES",
      note: "per sq ft, monthly"
    },
    area: "400–3,000",
    areaUnit: "sq ft",
    facts: [
      [
        "400",
        "",
        "sq ft, smallest"
      ],
      [
        "3,000",
        "",
        "sq ft, full floor"
      ]
    ],
    spec: [
      [
        "400",
        "",
        "sq ft, smallest"
      ],
      [
        "3,000",
        "",
        "sq ft, full floor"
      ]
    ],
    tenure: "Leases from 2 years",
    year: "Available now",
    furnished: "Shell or fitted",
    features: [
      "Open-plan floors",
      "Large windows",
      "Backup power",
      "Parking at the door",
      "Can be partitioned",
      "Guards at night"
    ],
    nearby: [
      "Mombasa Road",
      "Machakos Road",
      "Fuel and shops at the junction"
    ],
    images: {
      cover: "atrium-meeting",
      portrait: "atrium-tower-p",
      gallery: [
        "atrium-meeting-g",
        "atrium-floor-g",
        "atrium-hall-g"
      ]
    },
    alt: {
      "atrium-meeting": "Open office floor with floor-to-ceiling windows and a meeting table",
      "atrium-tower-p": "Glass office building against a deep blue evening sky",
      "atrium-meeting-g": "Open office floor with tall windows and a meeting table",
      "atrium-floor-g": "Office corridor with glass partitions and a pale floor",
      "atrium-hall-g": "Daylit hall with a glazed staircase and potted plants"
    }
  },
];

/* ---------- helpers ---------- */
export const agentOf = (l) => AGENTS.find((a) => a.slug === l.agent);
export const listingsOf = (a) => LISTINGS.filter((l) => l.agent === a.slug);
export const count = (loc) => LISTINGS.filter((l) => l.location === loc).length;
export const DEVELOPMENTS = LISTINGS.filter((l) => l.kind === 'development');
export const PROPERTIES = LISTINGS.filter((l) => l.kind === 'property');

/* Page titles and descriptions for the hand-written pages (generated into their <head>). */
export const PAGES = {
  'index.html': { title: `${BRAND.name} | Property Sales, Rentals & Management in Machakos`, description: `Land, houses and apartments for sale and to let around Kyumvi, Machakos, Athi River and Syokimau, plus property management. Call ${BRAND.name} on ${BRAND.phone}.`, image: 'cove-dusk' },
  'properties.html': { title: `Land, Houses & Apartments in Machakos | ${BRAND.name}`, description: 'Plots, houses, apartments and business space for sale and to let in Kyumvi, Machakos Town, Athi River, Syokimau and Malili.', image: 'azure-tower' },
  'developments.html': { title: `New Developments along Mombasa Road | ${BRAND.name}`, description: 'New homes in Kyumvi, Athi River and Syokimau: what is available, floor plans, building progress and payment in stages.', image: 'parkside-block' },
  'agents.html': { title: `Our Team | ${BRAND.name}`, description: `Who to talk to at ${BRAND.name} about homes, land, rentals and property management.`, image: 'atrium-meeting' },
  'contact.html': { title: `Contact & Viewings | ${BRAND.name}`, description: `Call or WhatsApp ${BRAND.name} on ${BRAND.phone}, or visit us at Machakos Junction, Kyumvi, behind TotalEnergies.`, image: 'ocean-villa' },
};
