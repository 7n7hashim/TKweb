# CLAUDE.md — Frontend Website Rules

> This branch (`evolve-pearl-estates`) is the site **set up for a real prospect: Evolve Pearl
> Estates**, an estate agency in Nairobi (Facebook page + `evolvepearl.merlin.site`; no real
> website). It is a **pitch**, not a launch — and do not touch the universal Vercel demo.
> (`universal-demo` holds the universal "Your Company Name" demo; `blu-main` holds Blu Real
> Estate. Don't mix them.)
>
> **Update 2026-12-17 — THIS IS NO LONGER A PITCH. The site is LIVE and INDEXED at
> `https://evolvepearlestates.co.ke`**, the firm's own domain, and it is the real website of a
> real business. The client paid, bought the domain (HostAfrica, DNS at `host-ww.net`) and it
> is the primary production domain on Vercel, with `www` 308-redirecting to the apex.
> `BRAND.noindex` is now `false` and every page is crawlable, so **anything wrong on this site
> is wrong in public and in Google's index** — the pitch-era safety net is gone. The old
> deployment URL `https://evolve-pearl-estates-demo.vercel.app` still serves the same build and
> is kept out of the index by an `X-Robots-Tag` header in `vercel.json`; it is not the site, so
> never put it in content, a canonical or a share link. The Vercel demo of the universal site
> is a separate project and is still untouched.
>
> **Update 2026-12-07:** the site now **builds on Vercel from a push** rather than from an
> upload, and the agency's dashboard is live on Cloudflare at
> `https://dashboard.evolvepearlestates.co.ke` (**moved 2026-12-18** from
> `evolve-pearl-dashboard.qb-test.workers.dev`, which now 404s — the zone's nameservers are on
> Cloudflare and the Worker answers on a Custom Domain). Those two facts are one mechanism: the
> dashboard's Publish is a commit, and the commit is what regenerates the pages. See
> "The dashboard" and Hard Rules.

## The client
- **Evolve Pearl Estates** — "Estate agent", Nairobi. Logo reads *evolve / Pearl Realty*:
  champagne-gold hairline house + olive branch on black (hence the near-black + gold palette).
- Real contact, taken from their page: **+254 725 880133** (phone + WhatsApp),
  **evolvepearl@gmail.com**. Posts are tagged Westlands; they publish no street address.
- Their own positioning: *"a progressive and proactive real estate agency specialising in real
  estate, residential & commercial sales and property management in and around Nairobi"*.
  Services on their link-in-bio: sales, rentals, investment guidance, viewings.
- **Note for the pitch:** their Facebook cover banner is branded **"Summit Urban Estate"** while
  the page name and logo say Evolve Pearl — the brand is inconsistent across their own channels.

## Ground rule: nothing invented
Everything on this site comes from the firm's own channels. They have published exactly **one**
listing, so the site carries exactly that:
- **LuckInn Ivy Residence**, Mogotio Road (behind GTC), Westlands — 23 storeys, completing
  December 2026. Two layouts: 3 Bed + DSQ 170 m² at KES 18.2M, and 176 m² at KES 22.2M, both
  with two balconies. Amenities as they listed them.
- The two layouts are also the site's two `property` listings, so search has something to filter.
- **No team pages.** They name no staff, so `AGENTS` is gone: the nav has no Agents tab, listing
  pages carry an enquiry card in the firm's name (`askCard`), and the homepage has a "Speak to us" band.
  **One face is LIVE** (2026-12-10): `AGENT` in site-data.mjs is
  `{ name: 'William Akumu', title: 'Real Estate Agent & Investment Advisor',
  photo: 'agent-portrait-p' }`, and `agentCard()` renders his card in that band — portrait,
  name, title, WhatsApp and the firm's number. **He is the only named person on the site.**
  Both the photograph and the wording came from him directly: the original file on 2026-12-09
  (1080×1334, already 4:5 — `brand_assets/stock-source/agent-portrait.jpg`, `agent-portrait-p`
  in the manifest at 480 / 800 / 1067, so the crop takes 13px off the width and upscales
  nothing), the name and title in writing on 2026-12-10, verbatim and in his capitalisation.
  Investment advice is on the services list their own link-in-bio publishes, so the title
  claims nothing the firm does not. **Neither field came from the phone screenshot of another
  portal's profile card he sent on 2026-12-08** (~553×347 inside, ~3× upscale) — do not use
  that screenshot for a photograph, a name or a title, then or later.
  **Changing either field changes who the site says he is: only on his word, in writing.**
  `agentCard()` still renders the waiting frame if `name` or `photo` is missing, and nothing at
  all if `AGENT` is `null` — those two states remain, and the rule behind them stands: **no
  stand-in face, no invented name, no invented title**, like `TESTIMONIALS`.
  **Still worth asking:** the portrait has been background-removed onto flat grey and carries a
  faint halo along his left shoulder — the untouched original would sit better.
- `construction`, `payment` and a unit's `available`/`total` are **optional in the generator** —
  they published none of them, so the site shows none. Don't fill them in.
- Photographs are **the firm's own** (8 interior shots of the LuckInn Ivy apartments, pulled from
  their Facebook photos at 1440px) in `brand_assets/stock-source/ivy-*.jpg`. The Unsplash files
  beside them are the universal demo's and are no longer referenced by `JOBS`.
- **`BRAND.hours` is his own since 2026-12-29** ("9 am to 5:30 pm, Daily", on WhatsApp). It is printed
  on the contact page and every enquiry card; `BRAND.openingHours` beside it says the same to
  Google. Change both together (core.test.mjs compares them).
- **The rest of their stock is now on the site** (10 listings, 4 developments): LuckInn Ivy plus
  Syokimau (7 layouts, from KES 4M), Diamond Ivy Apartments (8 layouts, Mandera Rd), the Mandera
  Rd ready-to-occupy homes (6 layouts) and four individually-priced ready units. Unit tables,
  prices, areas, amenities and payment terms are quoted from their own listing reels — **proof-read
  every figure against the posts before the pitch**, they were transcribed from reel overlays.
  **The photographs are the weak link:** `brand_assets/stock-source/reel-*.jpg` are stills from
  their reels and carry no caption saying which development each belongs to, so the pairing in
  `site-data.mjs` is a best read, flagged in a comment there. Ask the client for the real photo
  sets and swap them in. The stills are softer than the Ivy photographs — card and gallery sizes
  only, never a page hero elsewhere.

## The generator — edit data, not pages
- Pages: `index.html` (anchors `#about`, `#properties`, `#why`, `#services`, `#team` — now the
  "Speak to us" band — `#overview`, `#sell`), `properties.html` (search), `developments.html`,
  `contact.html`, plus generated `listing-<slug>.html`, the search pages and `privacy.html`. There is
  no `agents.html`.
  Nav: Properties · Developments · Services · Contact on desktop (the brand plate links home;
  "Home" is in the mobile panel and footer); header CTA "Book a viewing" from `xl`.
- **`scripts/site-data.mjs`** is the single place for: `BRAND` (name, descriptor, logo, mark,
  phone, WhatsApp, email, office + `postal`, hours, socials, disclaimer), `THEME` (colours),
  `LOCATIONS`, `BUDGETS` (the search/enquiry price bands), `LISTINGS` (kind `development` |
  `property`), and `PAGES` (titles/descriptions).
- **`node scripts/build-pages.mjs`** writes every `listing-*.html` (no inline
  `<style>`; their CSS is `assets/components.css` + `assets/listing-sections.css`) and injects
  head meta, header, footer, cards, search options, stats, contact details and the brand name
  into the four hand-written pages between `<!-- GEN:name -->` … `<!-- /GEN:name -->` markers.
  It also rewrites every `wa.me/…`, `tel:` and `mailto:` link on those pages to BRAND's.
  **Never hand-edit inside a GEN block** or a generated page.
- Removing a listing from the data deletes its page on the next run.
- Floor plans are schematic SVGs from `scripts/floor-plans.mjs` (keys: studio, 1br, 2br, 3br,
  4br, villa), labelled "illustrative" on the page. No per-room areas (they'd be invented precision).
- `site.js` reads the WhatsApp number from `<meta name="whatsapp">` (written by the generator).

## Enquiry capture (what the client asked for, 2026-12-05)
- Every listing page's enquiry modal and the contact form now take **name, phone, budget,
  paying by (cash / mortgage / instalments) and preferred viewing date**, and write them into
  the WhatsApp message one per line under the sentence. Blank fields are left out, never sent
  as "not specified".
- **Budget bands live in `BUDGETS` in site-data.mjs** and reach the modal through
  `<meta name="budgets" content="value|label,...">`, written by the generator — the modal is
  built at runtime by site.js, so this is what stops the form and the filters drifting apart.
  A listing matches a band when its **unit price range overlaps** it (`data-pmin`/`data-pmax`
  on each card, from `priceRange()`), not when its headline "from" price falls inside it:
  Diamond Ivy runs 7M–40M and must appear under both "5M – 15M" and "25M and above".
- **Nothing is stored.** These forms hand off to WhatsApp; there is no server and no database,
  so there is no lead list and no counts. That is the line between this and the paid dashboard.

## Social proof — what the client asked for on 2026-12-05, and what shipped
- **WhatsApp on every property.** Each property card carries a full-width WhatsApp button
  (`.dev-wa`) pre-filled with that listing's name, area and ref; development showcase rows got
  a `.btn-line` WhatsApp action beside "View development". The card is an **`<article>`, not one
  big `<a>`** — a link cannot nest inside a link — so the title holds a stretched `.dev-link`
  (`::after` covering the card, z-index 1) and the WhatsApp button sits above it at z-index 2.
  Keep that order if you touch the card, and keep `a a` at zero.
- **The 6-vs-10 count** the client caught: the homepage stat counted `PROPERTIES.length` (6) while
  properties.html lists properties **and** developments (10). The stat is now "Listings"
  = `LISTINGS.length`, so it can never disagree with that page's "Showing all N listings".
- **`BRAND.track`** is the firm's own claim (989 completed transactions, given by the client on
  WhatsApp). It is *their* figure, not sourced from any channel they publish — it renders as the
  `.record` ledger line before the "Speak to us" band. Set it to `null` to drop the band.
- **`TESTIMONIALS` now holds four real, named clients** (James Mwangi, Sarah Mitchell, David
  Otieno, Amina Hassan), supplied by the firm on 2026-12-08 and **confirmed by the user as
  people who are happy to be quoted by name** before anything was published. Quoted verbatim:
  no tightening, no invented roles, no invented dates. Four render as a 2×2
  (`.quote-grid--pairs`) because the fourth would otherwise sit alone on the three-column grid.
  The history matters for whoever comes next: the client originally asked to "just add some
  random names with good reviews", and that was refused — invented reviews under invented names
  are a false representation about the business under Kenya's Competition Act, and the exposure
  lands on him. The band was shipped in a visible waiting state instead until real ones arrived.
  **Confirm attribution before adding any more, and never populate this with invented people.**
  An entry needs both `quote` and `name` to render; an empty array drops the band.
- **`BRAND.social.instagram` and `.tiktok` are live** since 2026-12-09, when the client sent
  screenshots of both: Instagram `@evolvepearl` ("Evolve Pearl Estates") and TikTok
  `@evolvepearlrealty` ("Evolve Pearl Realty"). Neither was findable from their channels or a
  search, which is why they sat `null` until he sent them — a guessed URL would have sent his
  buyers to a stranger's account. Both carry the same mark, the same number and the same
  merlin.site link. `socialLinks()` renders whatever is set, and JSON-LD `sameAs` reads the
  same object. The two account names differ (Estates vs Realty) — the same brand split the logo
  and the Facebook cover already show.

## Sales copy, areas and the inline enquiry form (client's asks, 2026-12-08)
- **The homepage headline and the two lines under it are the client's own words**, sent on
  WhatsApp, so they are sourced like everything else: "Find your next home. / Make your next
  investment." in the hero, "Premium apartments, houses, land and commercial property across
  Nairobi…" as the deck, and "Explore carefully selected properties, compare prices and payment
  plans…" as `.home-search-lead` above the search band, where it describes what that band does.
  Set in sentence case to match the rest of the site; the client wrote Title Case.
  **Watch:** the deck claims *land*, which appears nowhere in their published positioning
  (they say "residential & commercial"). The hero eyebrow already said Land before this, so the
  claim is not new — but it is theirs to stand behind, so confirm it.
- **`AREAS` in site-data.mjs is a COVERAGE list, not an inventory list** — twelve areas the
  client named, of which only Westlands, Kileleshwa and Syokimau currently have listings. That
  is why they are **not** in `LOCATIONS`: LOCATIONS drives the search filters, and an option
  that can never return anything is a dead end. The band (`areas()`, `GEN:areas` on index.html)
  links the areas that have listings and shows a count taken from `LISTINGS`, and prints the
  rest as plain text — so nothing on the page claims stock they have not published. It is
  headed "Where we work", not "where we have inventory", for the same reason.
  **The footer carries the same list** (client's ask, 2026-12-08) and follows the same rule: an
  area with listings is a link with its count, one without is `text-white/60` plain text — 5.78:1
  on the footer's deep green, where the `white/45` it started at was 3.96:1 and under AA. Both
  the band and the footer read `AREAS`, so they cannot disagree. CBD was added the same day.
- **The inline enquiry form** (`leadForm()` in build-pages.mjs) sits below the grid on
  properties.html (`GEN:lead-form`) and, since 2026-12-29, is the last thing on every listing page
  ("Not the right one?"), where it asks for something else and says which listing they came from.
  Asking about the listing itself is the card's job (`askCard()`, see "The enquiry card"). Generated, because its location and budget lists are the same ones the filters
  use. It hands off to WhatsApp through the same `openWhatsApp` and `BUDGET_BANDS` as the
  enquiry modal, so the two cannot describe a band differently; blank fields are left out.
  **Still nothing is stored** — no server, no database, no lead list. The form says so.

## Write-up, amenities and unit types in the dashboard (client's ask, 2026-12-21)
- He created Muthangari Residency and "couldn't get the write-up in". The description box was
  labelled "the paragraph under the heading", three rows tall, and reopened showing only the
  first line — so he typed a heading. Worse, the edit form sent that one line back on EVERY
  Save, so changing a photo deleted every paragraph under it. Now the box is 12 rows, says
  "paste the full write-up", shows intro + paragraphs, and is sent only once touched
  (likewise amenities and units). `describe()` still splits it: first line = `intro`, the rest
  = `about`.
- **Amenities** box: one per line, cleaned by `cleanAmenities()` (bullets, ticks, repeats).
  Routed by `amenityField()`: a development's go to `amenities`, a property's to `features`
  — that is what the generator reads for each.
- **Unit types** (properties only): rows of type / size / price, cleaned by `cleanUnits()`,
  rendered by `unitTypes()` in build-pages.mjs as a table with a WhatsApp ask per row. Prices
  are normalised to "KES 120K a month" / "KES 8.6M" **because `priceRange()` reads the digits
  and K/M off the string** — "KES 120,000/month" would have filed a let at 120,000 million.
  A bare number means thousands for a let and millions for a sale; a non-number is refused.
  **A development's unit table is never written by the dashboard** (floor plans, availability
  are hand-authored); `editorFields()` sends `units: null` for one, so the form hides the box.
- Hand-authored listings go through `overrideFields()`, the same cleaning as `applyEdit()`.
  Both runtimes send `editorFields()` from `/api/listings`. Covered in core.test.mjs.
- Muthangari was filled in from his write-up (2026-12-21) in **both** the repo and KV: the
  Worker's Publish rebuilds content.json from KV, so a repo-only edit is wiped on the next
  Publish. Heading set in sentence case; his phone line left out (the page has the buttons);
  beds "2–3", area "1,335–1,940 sqft" (his figures). Baths left at his "2".
- The spec strip sets a figure longer than six characters smaller (`.spec-cell--long`): his
  "1,335–1,940" pushed a 360px phone to 419px. The facts under it (`.sheet-facts`, once the "At a glance" box) drop empty rows.

## A headline of his own (client's ask, 2026-12-22)
- "Can we have a slot for a headline when creating listings", e.g. "Syokimau studio, 1beds,
  2beds, 3 beds and 4 beds for sale". The create and edit forms now have a **Headline** box,
  stored as **`title`** (not `headline` — that name is already the two-part heading of the
  welcome section lower down). Optional: blank keeps the generated `searchPhrase()`.
- When set it is the listing page's **H1**, leads the **`<title>`** (as typed, not title-cased)
  and the meta description. `headingOf(l)` in build-pages.mjs picks it; `phraseHeading()` sets
  the place heavy wherever the headline names it, not only at the end.
- `cleanTitle()` in core.mjs: one line, spaces tidied, trailing full stop dropped, **kept in his
  words** (no fixing "1beds"), refused past 110 characters rather than cut. In `EDITABLE` and
  `OWNED_BY_APPLY`, so both runtimes clean it the same way; sent only once the box is touched.
- With no `title` the generator output is byte-identical to before (checked).

## Newest first, and the Publish that broke at 125KB (2026-12-23)
- "Is it possible to have the latest listing appear 1st". `LISTINGS` in site-data.mjs is now
  `added` **reversed**, then `BASE_LISTINGS`: both dashboards append in creation order and
  everything created there is newer than every hand-authored listing. The properties grid reads
  `LISTINGS` directly (it used to put every property before every development); the homepage
  featured row and every menu follow. The dashboard's own list uses `newestFirst()` in core.mjs.
- **Position is on the create form too** (2026-12-25, "he says no position tab": it was only
  on the edit form, which he never reaches while adding a listing). `buildListing()` runs it
  through the same `cleanPosition()`.
- **Position numbers (the user's call, same day).** Each listing's edit form has an optional
  **Position** box (`position`, an integer 1–999). Numbered listings go first, lowest first;
  everything else follows newest first, and a tie keeps newest-first order between the two.
  `cleanPosition()` refuses anything but a whole number; blank clears it. The site sorts
  `LISTINGS` **after** the overrides merge (a hand-authored listing gets its number there);
  both dashboards wrap their list in `byPosition()` and show the number as a badge. The two
  rankings are the same expression, held together by core.test.mjs. No numbers = no change.
- **Found on the way:** the site had not built since his 02:36 Publish. `toB64()` in
  worker.mjs was `btoa(String.fromCharCode(...bytes))`, and V8 throws "Maximum call stack size
  exceeded" past ~125,000 arguments. The photo manifest was 123,597 bytes at 02:20; Calla
  Residency's eight photographs took it over, so content.json committed, the manifest commit
  threw, and the build failed on a cover no manifest named. It now encodes in 32K chunks
  (tested on ~500KB). The missing 32 entries were rebuilt from KV (`photo:` records, `wrangler
  kv bulk get` takes 100 keys a call) and committed; every other entry was byte-identical.
  **content.json is 70KB and grows with every listing — the same wall was coming for it.**

## Developments, two more areas, visitor counts, copy protection (client's asks, 2026-12-24)
- **"The listings I have added are not featuring under developments."** Every listing he creates
  is a *property* (that form takes a unit table; a dashboard-made development cannot), so none
  could reach developments.html. Each property's edit form now has **"Show this under
  Developments too"** (`inDevelopments`). `SHOWCASE` in site-data.mjs = developments + ticked
  properties, and drives developments.html, the Developments menus and the homepage count.
  `DEVELOPMENTS` stays kind-only (payment plans, completion, floor plans are read off it). A
  ticked card carries `data-purpose="sale development"`; site.js matches any one word, so it is
  still under For sale / To let too. The showcase row shows bedrooms and status where a
  property has no unit table or completion date.
- **Ruaka and Thigiri** are in `LOCATIONS` and `LOCATION_KEYS`. The area is now **editable** in
  the edit form (`location`, `cleanLocation()`), and the "in Westlands." heading buildListing
  wrote follows it. The Ruiru mansion, the Thigiri house and Loftel Ruaka had been filed under
  Westlands (no option existed, or the default was left); moved in both KV and the repo.
- **Visitor counts** — `dashboard/stats.mjs`, a D1 database `evolve-pearl-stats` (binding
  `STATS`, schema in `dashboard/migrations/`). site.js sends one `sendBeacon` per page load to
  `https://dashboard.evolvepearlestates.co.ke/hit`, live domain only. A view is (Nairobi day,
  path) + 1; a visitor is a row keyed by SHA-256(SESSION_SECRET | day | IP | UA) — **no cookie,
  no IP stored**, bots skipped. The dashboard's **Website visitors** button shows today, 7/30/90/
  365-day totals, a bar chart and the most viewed pages (`/api/stats`, signed-in only). The Node
  server answers `unavailable`. Counting started 2026-12-24; nothing before that exists.
- **Copy protection** (site.js + the end of components.css): no right-click/long-press menu, no
  copy/cut, no image drag, no Ctrl/Cmd+S/U, `user-select: none` — **except inside form fields**.
  It stops casual copying only; a screenshot or the developer tools still get anything. Do not
  extend it to blocking clicks: links, WhatsApp and forms must keep working.

## Laptop uploads took one photo per batch; phone uploads were slow (2026-12-25)
- The upload key is `<slug>-<file name>`, and `slugify()` cut it at 60 characters. Laptop files
  are "WhatsApp Image 2026-12-24 at 12.20.15", so on a long slug every file in a batch got the
  same key and all but the first were refused ("already a photo called…"). Phone files
  ("IMG_2034") are short, which is why the phone worked. **`photoKey()`** in core.mjs keeps the
  head and the tail (where names differ); **`freeKey()`** adds -2, -3… instead of refusing.
  Both runtimes; overwrite still needs `overwrite=yes`. Tested on the Node dashboard with three
  4000×3000 "WhatsApp Image…" files on the Peponi Road listing: all three in, then reverted.
- **app.js shrinks a photo before sending it** (`shrink()`): over 900KB → at most 2400px on the
  long edge, JPEG 0.9 (the biggest crop the site makes is 1600). Anything the browser cannot
  decode, or that would not get smaller, goes up untouched. The kept original is that 2400px file.

## "Also available" on the card (client's ask, 2026-12-24)
- Under a card's type · area line: **"Also available: 1, 2, 3 & 4 bedrooms"** (`.dev-also`,
  `alsoLine()` in build-pages.mjs). The dashboard's **Also available** box (`alsoAvailable`,
  `cleanAlso()`: one line, ≤60 chars, a pasted "Also available:" stripped) wins; blank, it is
  written from the unit table's names (`bedSizesOf()`: "Studio", "1bedoom", "4beds plus dsq"…)
  **only when two or more sizes are there**. A listing with neither shows no line — Mara Forest
  Residences, the one he pointed at, has no unit table, so its line is his to type.

## The category bar (client's ask, 2026-12-24)
- He sent another agency's bar (Home · Prime locations · Apartments for sale · Houses for sale ·
  Apartment for rent · Office spaces). The user chose to **replace** ours, keeping Developments
  and Contact. Desktop bar is now: **Prime locations ▾ · [CATEGORIES] · Developments ▾ · Contact**.
- `CATEGORIES` in build-pages.mjs (from `CATEGORY_DEFS`): apartments/houses for sale, to let,
  offices, land — each a properties.html filter, **written only while stock answers it**,
  counted as the filter counts (`purposesOf` + `typeKey`). No offices today, so no "Office
  spaces"; it appears by itself when one is listed. Prime locations (`AREA_ROWS`) = All
  properties + every area with a listing, two columns past eight rows.
- **It needs room**: the desktop bar shows from `xl` (1280) — below that the hamburger — at 12px
  / 0.06em, `gap-6`, `whitespace-nowrap`. **"Book a viewing" is gone from the desktop bar**
  (the header is capped at 1400px and six links fill it); it stays in the mobile panel and on
  every listing. Developments' panel opens from its right edge (`.nav-pop--end`): centred, it
  ran 44px off a 1280 screen. Re-measure if a category or a long area name is added.
- **Sub-dropdowns (client's ask, same day):** a sale category opens **Ready / Off plan**, a let
  **Furnished / Unfurnished** (`SPLITS`), headed by "All …", each row only while stocked. They
  link with `&stage=ready|offplan` / `&furnish=furnished|unfurnished`; site.js filters on
  `data-stage` / `data-furnish` (no on-page control — shown in the count line, cleared by
  "Clear filters" and by choosing another purpose). `stageOf()` / `furnishOf()` decide: the
  dashboard's **"Ready or off plan"** (`stage`) and **"Furnishing"** (`furnished`) boxes win;
  otherwise his status line / completion date (off plan tested first), or his write-up when it
  names exactly one of furnished/unfurnished. A listing saying neither ("For sale") is in no
  sub-row but still under the parent. 1280px clearance is down to **36px** with the carets.
- The mobile Properties branch lists the same CATEGORIES (plus short lets and developments).
  `PROP_ROWS` and the old Properties dropdown are retired. Services is in the mobile panel and
  footer only (NAV still drives both).

## One listing's edits were saved into others (found 2026-12-27, live since 2026-12-06)
- `wire()` in app.js added its handlers to the pane, which is never replaced, so every listing opened
  since the page loaded kept a live draft. "Main", every box and every Save went to all of them. Now
  each is added with `{ signal }` and `unwire()` removes them when another opens. **Never add a
  listener to `[data-pane]` from inside `wire()` without it.** core.test.mjs holds this.
- Saves carry `x-dash-form` (`FORM_VERSION`, core.mjs and app.js); an older tab is told to refresh.
- **Do not take a listing's write-up, units, amenities, cover or position from before that date
  as his own**: check it belongs to that property. History is in `scripts/content.json`'s commits.

## The full sweep (2026-12-28)
Ten dashboard faults with one cause: work that finished on its own redrew the open form.
- **`refresh()` redraws the LIST, never the pane.** A photograph finishing, or a Save on another
  listing, used to wipe a half-written property. Never call `renderOne()` from anything the
  person did not just press.
- **`form.patch` holds what was touched, and only that is sent.** `save(form)` puts it back if
  the save fails.
- **Uploads are one queue for the page** (`batches`, `sendPhotos()`), outside `wire()`.
  `POST /api/photo?listing=<slug>` needs `x-dash-form` and puts the photograph on the listing
  itself (`attachPhoto()` in core.mjs). It used to take a Save afterwards, and when that Save
  was refused nothing was said: he sent the same 11 Kilimani photographs three times. 79
  photographs from before this are in the library and on no listing. Harmless; left there.
- **`changeContent()` in store.mjs is the only way to write content** on the Worker: a row that
  changed since it was read is not overwritten, the change is made again on top. `saveEdit()`,
  `attachPhoto()` and `keepUnseen()` in core.mjs are the rules, shared with server.mjs.
- **"Main" keeps the old main photograph**, in the gallery. It used to drop it: eleven listings
  lost the first photograph uploaded to them. Not put back; that is his to say.
- A sign-in that runs out brings up the sign-in screen and repeats the request after. Leaving a
  listing (or a half-filled new one) with typing on it asks first. Publish waits for uploads and
  unsaved typing. A dropped connection after "Create it" no longer offers to create it again.
- `describe()` kept 240 characters of the first paragraph and threw the rest away. It keeps all.

On the website (`scripts/build-pages.mjs`; LISTINGS and listings.json are untouched by these):
- `maxBeds()` reads the unit table and "Also available" as well as `beds`: the "3+" filter was
  missing 12 listings. `priceRange()` reads both ends of a range typed into the price label.
  The structured data still gives the listing's own bedroom count.
- `coverOf()`: a main photograph chosen from the gallery is stored as its crop (`x-g`), which is
  smaller and has no share card. Use `coverOf(l)`, never `l.images.cover`. `altOf()` finds the
  description under any crop's name.
- `summaryOf()` / `linesOf()`: his adverts open with the website's address, so 16 listings
  described themselves to Google as "www.evolvepearlestates.co.ke". Use these, not `l.intro`.
- The bedroom search pages still count a property by its own `beds` only, not its unit table.
- **Corrected 2026-12-29, on the user's word, in D1 and here:** a wrong phone number in the write-ups of
  Golden Apple, Gaia Brookside and Gemini; the dead address evolvepearlrealty.co.ke in three
  write-ups; a studio at KES 39M (his text: 3.9M), a Zen Gardens 1 bed at KES 96.2M (9.62M) and a
  4 bed at KES 39K (39M, confirmed by him). **One unit price typed wrong reaches other pages:** the
  39K had properties.html saying homes start at "KES 0.039M".

## Google's four tools: Search Console, Analytics 4, Tag Manager, PageSpeed (2026-12-31)
- **Search Console** has been connected since 2026-12-19: a Domain property, proved by a DNS TXT record
  at Cloudflare (delete that record and the connection goes). **PageSpeed Insights** is a test, not
  something to connect.
- **Analytics lives only INSIDE Tag Manager.** `BRAND.tagManager` holds the container's ID ("GTM-…");
  `null` means nothing from Google, no notice, and no Google section on the privacy page. Never add a
  `G-…` tag to the pages as well: every visit would be counted twice.
- **Live since 2026-12-31:** container `GTM-NC4867LS` (Google made it with the web stream), Analytics
  property "evolvepearlestates.co.ke", `G-W4QDKDXS30`. Both are under the developer's Google account, which
  also holds other businesses: touch only the ones named Evolve Pearl.
- **Google's defaults had to be turned off**, and must stay off or `privacy.html` stops being true: "Allow
  user-provided data capabilities" (it reads emails, phone numbers and addresses off the page by itself),
  automatic form, outbound click and history events, Google Signals, and the account's data sharing boxes.
  To check, read the `"tags"` list in `https://www.googletagmanager.com/gtm.js?id=GTM-NC4867LS`:
  `__ogt_1p_data_v2` must say `vtp_isEnabled:false`. A change in Tag Manager is live the moment it is
  published there, with no build and no test here.
- **Nothing from Google loads until the visitor taps "Allow"** (site.js, under "Google Tag Manager").
  Google's Analytics terms ask for a privacy policy and for consent where the law requires it, and
  Kenya's data commissioner asks websites to tell people about cookies and give them a choice. It also
  keeps the pages as fast as they were. The answer is kept in `localStorage` (`analytics-choice`) and
  can be changed on `privacy.html`; "No thanks" also deletes the `_ga` cookies. Advertising storage is
  always denied. Live domain only, and never for automated browsers.
- **So Google's figures count only people who tapped Allow.** The dashboard's own count (no cookies)
  still counts everyone. The two will never agree; that is not a fault.
- The notice (`.consent`) comes in on the **first scroll**: on arrival it covered the home page's two
  buttons on a small laptop and a small phone. Both answers are the same size. Keep it so.
- One event, `generate_lead`, with `lead_method` (whatsapp, call, email, enquiry form, viewing form,
  contact form) and `lead_listing`. **Nothing typed into a form is ever reported.**
- `privacyPage()` writes `privacy.html`. It describes what the site really does (forms save nothing, a
  daily count without cookies, who delivers the pages). **Change what the site collects and you must
  change that page** and its `PRIVACY_UPDATED` date. core.test.mjs holds the pieces together.
- From PageSpeed: every page now has one `<main>`, and three pale texts were darkened to pass AA.
- **`bareSize()` in site-data.mjs**: he types "129 - 133 sqm" and the page adds "m²", so five listings
  gave the unit twice and ran off a 360px phone. The unit he typed is taken out of the figure and
  believed. The dashboard still shows him what he typed. Found with it: all 51 floor sizes told Google
  square feet for square metres (`floorSize` in the JSON-LD); they now carry the listing's own unit.

## The marks in what he pastes (the user's yes, 2027-01-02)
- His write-ups come out of a chat assistant with `**bold**`, `## headings`, `- lists` and `| tables |` still
  marked. `writeUp()` in build-pages.mjs turns them into the real thing (`.wu-head`, `.wu-list`, `.wu-table`).
  **What he saved is never changed**, and core.test.mjs checks every word of every write-up is still printed.
  A `|` inside a sentence and a `5*` are his and stay. `summaryOf()` uses `plain()`.

## His listings checked against his own write-ups (the user's "fix everything", 2027-01-02)
- 65 listings corrected in D1 and here, each from his own text: prices, one size, areas (Altura to Upper Hill,
  Pampas to Kitengela, Zen Gardens to Riverside, Avana Oasis to Lavington), room counts, spelling, road names.
  Slugs were not touched. The listing named "3" is now "Silver Hill Townhouses"; its address is still `listing-3.html`.
- Found with it: changing the area left the old `address` on the card ("westlands, Nairobi" on a Lavington
  villa). `overrideFields()` now moves an address `buildListing()` wrote; one he typed stays.
- **"Rooms, size and road" on the edit page** (the user's yes, same day): `beds`, `baths`, `area`, `address` used
  to be settable only when creating. `cleanCount()`, `cleanArea()` and `cleanAddress()` in core.mjs serve both
  forms; `applyEdit()` rewrites `facts` (the figures strip) with them. Only on listings he made: a hand-authored
  one names its figures in sentences. `type` still cannot be edited.

## The price boxes garbled ranges and decimal commas (found 2027-01-02)
- `normalisePrice()` threw away everything but digits and dots before reading the number, so two prices ran
  together: "8.8M – 9.7M" was saved as 8.89M, "12M – 12.9M" as **KES 1.213K**, "12,5M" as 125M. Nothing was
  refused. It reached the live Riverside duplexes (all seven rows) and South B (the 1 bedroom), and the
  1.213K had properties.html saying homes start at "KES 0.001213M".
- Now figures are read one at a time (`figure()`), a comma or space is a thousands mark only before exactly
  three digits, and `cleanUnits()` **keeps a range**: "KES 8.8M – 9.7M". `priceRange()` reads both ends.
- `checkSale()` refuses a sale price under KES 50,000 and says what it came out as. `priceRange()` ignores one.
- **A unit price saved before this date may be two figures run together.** His write-up has the real ones.
  Eight were corrected on 2027-01-02, in D1 and here, on the user's word.

## Long write-ups never appeared (2027-01-01)
- "The latest listing doesn't capture the write up": it was saved, published and in the page, but at
  opacity 0. `[data-reveal]` waited for 12% of the element to be on screen, and a write-up over about
  eight screens tall can never show 12% of itself. 18 of 64 listings on a 360x560 phone, 4 on a 1366x640
  laptop. The threshold is now **0**; never make it a share of the element again (core.test.mjs).
- **No check of ours could see it**: site.js turns motion off when `navigator.webdriver` is true, so
  verify-pages.mjs and every Puppeteer screenshot get the finished page. To test what a visitor sees,
  launch with `--disable-blink-features=AutomationControlled`, make `navigator.webdriver` false, and
  confirm `<html>` has no `no-anim` class.

## "View on the site" went nowhere (2026-12-28)
- The button linked to `/../listing-<slug>.html`, which on the live dashboard is the dashboard's own
  address: a 404 for every listing. Both runtimes now send `url` per listing (the website's address, or
  `null` until its page is live, read off listings.json). With `null` the button says "Not on the
  site yet", and pressing it checks again.

## The enquiry card beside every listing (client's ask, 2026-12-29)
- "Is it possible to have something like this next to each listings", with a photo of another
  agency's card and a Ravi Homes page. Every listing page now has **`askCard(l)`** to the right of
  the photographs: name, phone, email, a question, "Send on WhatsApp", then the firm's number,
  email and "Book a viewing". From 1024px it is level with the photographs and stays in view
  (`position: sticky`) until the write-up ends; below that it comes **before the write-up**, straight
  after the photographs and figures (2027-01-01: it used to follow the write-up, up to eleven screens
  down on a phone, and the client took it for not opening).
- **It stores nothing.** It is a `[data-lead-form]` like the other two and opens WhatsApp with the
  message written out. What it says first is `data-lead-opening`, written by the generator, so it
  always names its own listing with area and ref. The button says "Send on WhatsApp" because that is
  what happens; the reference said "Send message", which would promise an inbox there is not.
- **Every enquiry about a listing carries the link to its page** (client's ask, 2027-01-01), on its own line
  under the opening sentence: `waListing()` in the generator for the WhatsApp buttons, `data-lead-link` on the
  card, `listingLink()` in site.js for the viewing form and the contact form.
- **Opening hours** (`.ask-hours`) sit in the space beside "Book a viewing", so they add no height on a
  laptop. Below 1280px they take a line of their own.
- The page order is `.lhero` (name, place) → `.ldetail` (photographs, `.sheet` with the figures and
  facts, write-up; the card beside all three) → unit types → the rest → `leadForm()`. `.sheet`
  replaced both the full-width spec band and the "At a glance" box. `deskBlock()` is gone.
- **The whole card must fit a laptop screen while it follows**: 585px at 1366×641, and a tighter one
  under 640px of height (a laptop set to 150%). Measure again before adding a row to it.
- The message box draws its border on the label (`.ask-field--area`), so a long question scrolls
  under its name instead of behind it. Inputs stay 16px or an iPhone zooms in on a tap.
- **Found on the way, on live pages:** 20 of 64 headings over the write-up were wrong ("3 in
  Kilimani." cut at the first comma of the name; "Loftel Ruaka in Ruaka."): `overviewHeading()` needs
  a word in it and names the area once. Three developments' figures strips gave the price twice and
  no size: `bandCells()` skips a fact that is a price. core.test.mjs holds the card, the headings and
  the strip.

## Renaming a listing (client's ask, 2026-12-27)
- The edit form has a **Name** box for listings created in the dashboard (`cleanName()`, applied in
  `applyEdit()` only). The slug never changes: the old address is indexed and already shared.
  Hand-authored listings have no box, because their copy names them in its sentences.

## Photographs are resized in the browser (2026-12-27)
- Cloudflare Images allows 5,000 unique resizes a month free (format does not count, so ~5 per
  photograph, ~1,000 photographs); December was at roughly 4,200. `prepare()` in
  `dashboard/public/app.js` now makes every size before uploading and sends them as `crop:<name>`.
  `cropPlan()` in core.mjs is the list; the Worker measures each one with `IMAGES.info()` (free)
  and **falls back to the Images binding for the whole photograph** if any is missing or the wrong
  size. The reply says `resizedBy: browser | cloudflare`; the reason goes to the Worker log.
- `SHAPES` reaches the form in `/api/listings` `options.shapes`. Change a shape there only.
- **No AVIF for these** (no canvas writes it): the manifest says `avif: false` and the generator
  serves WebP alone, about 30% heavier at full width and up to twice at 640. Older photographs keep AVIF.
- Safari and every iPhone browser cannot write WebP from a canvas; they load libwebp from
  `dashboard/public/vendor/webp` (unmodified `@jsquash/webp`, 281KB, only when needed).
- An upload sends more data than before (the sizes add roughly 0.3-1MB a photograph).
- The Node server ignores the crops and uses sharp, so a laptop run does not exercise this path.

## The dashboard's state moved from KV to D1 (2026-12-27)
- He hit the free plan's 1,000 KV writes a day (1,107; about 620 of them were the previous day's
  metadata upgrade). `dashboard/store.mjs` now keeps the photo library (`photos`, one row per
  photograph) and content.json (`content`, one row per listing) in `evolve-pearl-stats`, the
  visitor counter's D1 database, binding `STATS`. Free allowance: 100,000 rows written and 5M
  read a day, shared with the counter. **Every mention of KV below this is history.**
- **Content edits made by hand go to D1 as well as the repo**, or the next Publish wipes them:
  `npx wrangler d1 execute evolve-pearl-stats --remote`, table `content`, part `added`.
- `saveContent()` writes only the rows that changed, so two people editing two listings no longer
  undo each other. A listings view reads one row per photograph: ~800 today, so ~6,000 views a day.
- The old KV namespace `6dea6a2b364d4e068f61e04f8f371877` is an untouched backup as of the move;
  nothing reads it. Rolling back to Worker version `2f831c91` would lose edits made since.
- Storage errors reach the agency in plain words; the detail goes to the Worker log.
- `worker.test.mjs` works again (it had been crashing since KV `list()` arrived) and runs the real
  SQL and migrations on `node:sqlite`. `wrangler dev --local` cannot test an upload: its R2 refuses
  the Images output stream ("known length"), which the real one accepts.
- Limits that remain: Vercel's 100 builds a day (~50 Publishes) and Workers' 100,000 requests a
  day (dashboard and visitor beacons together).

## Limits on how much he can post (checked 2026-12-26)
- **KV: 1,000 operations per Worker request, every plan.** `uploadsManifest()` read one KV key
  per photograph — 538 after nine days — so Publish and the listings view would have failed at
  ~990. A bulk read of 100 keys is one *operation*, so that fixed the per-request limit…
- **…but the account is on the Workers FREE plan: 100,000 KV reads, 1,000 writes, 1,000 lists a
  DAY** (reset 00:00 UTC = 03:00 Nairobi), and bulk reads are **billed per key**. Every listings
  view read ~620 records, so on 2026-12-26 he hit "KV get() limit exceeded for the day" (125k
  reads, 861 writes, 209 lists). Now each photo record is also the key's **metadata**
  (`putPhoto()`, ≤1,000 bytes; records are ~540, max 706), and `uploadsManifest()` builds the
  library from `list()` alone — **zero reads**. Old records are upgraded 100 per call, failures
  ignored. Tested under `wrangler dev`: 1,250 bare records → reads 1,250, 1,150 … 0.
  **Never loop a KV read per photo or per listing.** Usage: GraphQL
  `kvOperationsAdaptiveGroups` with the wrangler OAuth token.
- **Writes are the next ceiling on the free plan**: one per photo uploaded and one per Save —
  861 on a busy day. Workers Paid ($5/month) removes the daily caps.
- **Cloudflare Images**: published free allowance is 5,000 unique transformations a month, but
  this account's analytics (`imagesTransformationsAdaptiveGroups`) show December at 6,690
  requests with **0 billable**, and uploads kept working past 5,000 — no cap in effect today.
  ~12 transformations per photograph.
- **Vercel Hobby (confirmed via API: team zt6, plan hobby): 100 deployments a day**; each Publish is two commits = two builds (~50
  publishes a day). Hobby is also for non-commercial use — this is a business site.
- Everything else is roomy: 25MB a photo, content.json 152KB against GitHub's 100MB, R2 10GB free.

## Two listings 404'd after Publish (2026-12-26)
- `SEARCH_FILE_RE` (the clean-up that deletes search pages with too few listings) matched any
  `…-for-sale-in-<area>.html`, **listing pages included**. He names listings "5 bedrooms plus 2
  dsqs for sale in Lavington", so a listing in an area with no search page yet was written and
  then deleted by the same build: that one and the Runda Paradise mansion were 404 live. The
  pattern now excludes `listing-`/`agent-`, and the clean-up also skips anything `want` holds.
  core.test.mjs holds both. **Check after a build that every LISTINGS slug has a page.**

## Ten more areas (client's ask, 2026-12-26)
- Tatu City, Kiambu, Mugutha, Kabete, Lower Kabete, Utawala, Sabaki, Athi River, Kitengela,
  Rongai Gitaka — in `LOCATIONS` and `LOCATION_KEYS` (33 now). Ruiru was already there. He wrote
  "sabaki utawala": filed as **two** places (Sabaki is off Mombasa Road by Athi River, Utawala
  off the Eastern Bypass). Labels match the dashboard's `LOC_LABEL` (derived from the key).
- core.test.mjs's own `toB64` helper hit the same 125K-argument wall as the Worker had
  (content.json is now 152KB, the manifest 372KB) and now chunks; the live-manifest check
  compares in `stableJson` order (grouping reorders keys; nothing is lost).

## Langata, Kikuyu, Kikuyu Kamangu (client's ask, 2026-12-27)
- Added to `LOCATIONS` and `LOCATION_KEYS` (36 now). Kikuyu and Kikuyu Kamangu are two separate
  places, as he wrote them.
- **South B and South C** added the same day (38 now). The ask read "South and South C"; the first
  was taken to be South B, its neighbour.

## Twenty-one areas in the dashboard (client's ask, 2026-12-21)
- He sent a screen recording of the create form's "Where it is" menu (eight areas) and a list
  of 21 to choose from. **`LOCATIONS` now holds all 21** (Riverside, Kitisuru, Loresho, Gigiri,
  Runda, Valley Arcade, Ngong Road, Mombasa Road, Ruiru, Ngong, plus Nyali, Mtwapa and Vipingo
  under a new `coast` region), and `LOCATION_KEYS` in core.mjs matches it, A–Z. The form
  preselects Westlands, so an untouched menu files a listing where the old default did.
- **That makes LOCATIONS "where a listing can be filed", not "where there is stock"**, so the
  search filters (properties.html, the homepage band) now offer **only areas with a listing**
  (`locationOptions()`), dropping Lavington, Upper Hill and Karen, which had been dead ends
  since launch. The enquiry form passes `{ all: true }`: asking for Runda is fair before
  anything is listed there. An area appears in the filters on the Publish that gives it a
  listing.
- `AREAS` (the "Where we work" band and the footer) is unchanged, because it is his coverage
  claim and this list was a menu of options. The homepage "Areas" figure now counts AREAS and
  links to `#areas` on that band. It used to count LOCATIONS and point at a `contact.html#areas`
  that does not exist.
- The footer printed AREAS once per region; it now prints one Nairobi block.
- The blurbs for the 13 new areas are plain geography written by us (as the first eight were).
  They appear only on a listing page in that area.

## Letting term — short (BnB) vs long (client's ask, 2026-12-08)
- A listing with `purpose: 'rent'` carries **`term: 'short' | 'long'`**; sales carry none. The
  properties page shows a second pill row (`.filter-term`, `[data-term-row]`) **only while "To
  let" is the chosen purpose**, and picking any other purpose clears the term — a term left set
  behind a hidden row would filter invisibly. The homepage band has the same row feeding a
  hidden `term` input, so its GET still works with JavaScript off.
- The filter reads `data-term` off each card, written by `propCard()` for rentals only. URL
  param is `term=short|long`, and a deep link restores the row, the pill and the count
  ("Showing 0 of 11 — short-term lets").
- **They have no rentals yet** — all 11 listings are sales — so these two return nothing today,
  exactly as "To let" already did before this. That is a filter finding nothing, not a claim:
  the empty state says so and offers to take an enquiry. The moment a let is added in the
  dashboard it works.
- The dashboard's create form has a **"Letting term"** select that appears only when "To let" is
  chosen; `buildListing()` defaults a let to `long` (what an agency means by "to let" unless it
  says otherwise), falls back to `long` on junk, and titles a short let "Short-term let" unless
  a status is given. Covered by `core.test.mjs` (66 checks).

## The buyer's guide band and the mobile menu (client's asks, 2026-12-08)
- **`marketGuide()`** writes the `GEN:guide` band under the listings on properties.html. The
  client sent VorsaGroup's guide section as the reference; **theirs quotes market-wide rental
  yields (6–8%) and capital appreciation (8–12%)**, which this firm publishes nowhere. Those are
  claims about the market, not descriptions of a flat, so the band carries **only figures
  computed from their own stock**: the KES 4M–40M span (`priceRange()` across `LISTINGS`), the
  layout count off the developments' unit tables, the areas with listings, how many are "Ready
  to occupy", LuckInn Ivy's completion date, and the two `payment` terms they published. Add a
  yield, a growth rate or a demand claim only with the client's own figure in writing.
- The amenity row is the **union of every listing's `amenities`**, deduped where their captions
  name one thing twice (anything contained in a longer phrase is dropped: "CCTV" under "CCTV and
  security"; playground/play area collapse together).
- **Properties carries a dropdown on the desktop bar (client's ask, 2026-12-17).** He pointed at
  the nav and asked for "For sale / To let". The rows are `PROP_ROWS` in build-pages.mjs —
  **the same list the mobile branch opens into**, so the two menus cannot offer different
  things, and every row is counted off `LISTINGS`, so neither can advertise a filter that
  returns nothing. Today: All listings 14 · For sale 7 · To let 2 · New developments 5.
  The link itself still goes to properties.html for anyone who just wants the page.
  **It is pure CSS** — `:hover` and `:focus-within` in components.css, so it opens for a
  keyboard with JavaScript blocked; site.js only adds Escape to close. `.nav-pop::before`
  bridges the 18px gap to the link, or the pointer crossing it would close the menu. The panel
  is the light one in **both** header variants: a translucent panel over a photograph is where
  contrast goes wrong. Worst pair is goldtext on the hovered row's limestone, 5.75:1.
  **"To let" collapses when only one letting term is in stock.** With both, the menu splits
  into short and long; with one, it says plainly "To let" and links to every let — "To let —
  long term" when there are no short lets advertises a choice the site cannot offer.
- **Developments opens a two-column dropdown (client's ask, 2026-12-17).** He asked for the
  areas — "Kilimani, Kileleshwa, Syokimau, Westlands" — under Developments. `DEV_ROWS` in
  build-pages.mjs holds two groups: **By area** (All developments, then each area with a count)
  and **Each development** (the five by name). Two columns because the rows answer two
  different questions, and a single ten-row list makes you read all of it to find either; the
  two headings are the only labels in the bar and they earn it by naming what each column is
  for. The mobile branch renders the same rows flat, so the menus cannot drift.
  **An area is listed only where a development actually stands.** Kilimani is the case that
  proves the rule and the one the client named first: they have a listing there (PineCrest, a
  let) but no development, so a Kilimani row under Developments would open on an empty page.
  It appears by itself the day one is added — do not hand-add an area here.
  The area rows carry **both** filters (`?purpose=development&location=…`), so they return the
  developments in that area rather than everything there, and the page says so: "Showing 2 of
  14 — new developments in Kileleshwa". The menu counts are the same numbers, off `LISTINGS`.
- **`site-header--dark` is the DARK hero's class; `site-header--hero` is both overlay variants.**
  White nav ink was scoped to the latter, so from the day the homepage hero went light
  (2026-12-05) hovering any nav link there turned it white on a pale plate — invisible, and
  live for twelve days. The rule now lives in components.css under `.site-header--dark`, and
  index.html's stale copy (commented "the homepage header sits on the dark hero") is gone.
  No page uses the dark variant today; the variant exists, so the tone has to.
- **The mobile menu has branches** (`MOBILE_GROUPS` in build-pages.mjs), the client's ask after
  VorsaGroup's Buy/Rent/Prime-locations accordion. Built from `<details>`, so it works with no
  JavaScript. Properties and Developments **replace** their plain nav links and carry the page
  itself as the first row; Prime locations sits beside Properties. Every row is derived from
  `LISTINGS`, so a branch can only offer what exists — no rentals today means no "To let"
  branch, and the type rows are suppressed while every listing is an apartment ("Apartments 11"
  beside "All listings 11" narrows nothing). Tones: `.mnav*` in components.css, with a
  `.mnav--dark` twin for the dark header variant (unused today, allowlisted in check-contrast).
- **The header plate steps down below 640px** (mark 27px, name 10.5px, padding 16/13/12) — it was
  taking a quarter of the fold on a phone. Desktop and the 1024px step are unchanged.

## Embassy Residence, Parklands — and the rule for renders (client's ask, 2026-12-11)
- The client sent a **fifth development**: Embassy Residence, Ring Road in Parklands, three
  layouts (1 bed 68–77 m² from KES 8.16M · 2 bed 102–149 m² from 12.24M · 2 bed + DSQ
  146–152 m² from 17.52M), twenty published amenities, completing **March 2030**. Figures are
  his, unchanged. **The prose is not his** — what he forwarded was scraped off a web page (the
  image alt text runs into the sentences), so the facts were kept and the sentences written in
  this site's voice, like every other listing's. Copying another firm's marketing copy onto his
  site is the one thing that was not going to happen.
- **The pictures are the developer's RENDERS, not photographs** — the building does not exist
  until 2030. A listing may now carry **`imagery`** (a short note, here "Artist's impression");
  `gallery()` prints it on every frame as `.res-caption`, which got a dark chip so it holds
  over a pale dusk paving. Every alt begins "Artist's impression of…", the status badge reads
  "Completing March 2030", and the listing's own copy says the pictures are impressions. **Use
  `imagery` on any future off-plan listing illustrated with CGI** — four signals is the floor,
  not decoration.
- **Parklands was added to `LOCATIONS` and to `AREAS`.** It was not on the twelve the client
  dictated on 2026-12-08; it is there because he now has stock there, which is the strongest
  form of a coverage claim. LOCATIONS gets it because the filter can now return something.
- **`GUIDE_TAGS` caps the guide band's amenity row at 18**, ordered by how many listings carry
  each one. Embassy's twenty took the plain union to 32 tags and filled the tail with waiting
  areas and staff canteens. Nothing is lost: each listing page still prints that building's
  full published list, and the note under the row says the row is a selection. Embassy's own
  `amenities` array is **ordered by us** (resident-facing first, back-of-house last) rather
  than by the developer's ground/rooftop grouping — that ordering is what the cap reads.
- The renders arrive at web resolution (1024px, one 1500, the tower 768×960), so like the reel
  stills they are **card, portrait and gallery sizes only**. Most gallery crops emit the 640
  step alone; that is what a 1024px render has. The night-lounge render is 1024×449 and too
  short for a gallery or portrait crop at all, so it was left out rather than blown up.
- **Confirm with him:** the developer's name (the renders are theirs and the site credits
  nobody), whether there is a deposit and payment schedule like Syokimau's, and whether
  8.16M / 12.24M / 17.52M are current — they are precise enough to look like a conversion off
  another currency, and a stale price is the one error a buyer acts on.

## Search pages and the listing head (client's ask, 2026-12-20 — on branch `seo-landing-pages`, awaiting his approval)
- He sent eleven phrases with the page each should rank on ("3 bedroom apartments for sale in
  Nairobi", "Apartments for sale in Kileleshwa", "Land for sale in Nairobi"…) — "multiple pages
  ranking for different searches rather than relying on homepage alone" — and a Ravi Homes
  listing as the model for a listing page: "Images then property details below it."
- **`SEARCH_DEFS` in build-pages.mjs defines every search page; `searchPage()` writes it.**
  A page is written only while **`MIN_LISTINGS` (2)** listings answer it — below that it is not
  written, not in the sitemap, the footer or any link, and an old copy is deleted
  (`SEARCH_FILE_RE`). On 2026-12-20 that is 8 of the 11: 1/2/3/4-bedroom Nairobi, Westlands,
  Kileleshwa, Syokimau, houses for rent. **Not written:** Kilimani sale (its one listing is a
  let), commercial, land (none listed), Parklands and 5-bedroom (one each). They appear by
  themselves on the next Publish once stock exists. **Never hand-add one** — an empty "land for
  sale" page is a doorway page to Google and a false claim of stock to a buyer.
- Every figure and every FAQ answer on a search page is computed from `LISTINGS`; the only
  prose about a place is the `LOCATIONS` blurb the site already shows. No market claims.
  FAQ is visible markup only — no `FAQPage` JSON-LD (Google limits that rich result to
  government and health sites). Each page carries `CollectionPage` + `ItemList` + `BreadcrumbList`.
- Bedroom pages read the developments' **unit tables** (`homesOf()`), so a development is on the
  1-bedroom page only if it has a 1-bedroom layout. A development layout that is also listed as
  a property (the two LuckInn Ivy units) shows once in the comparison table, as the property.
  Rows are **layouts**, not homes — a development's unit table lists types, not individual flats.
- **"Houses for rent in Nairobi"** is written because a Nairobi "house to let" means any home,
  but its H1 says "Houses and apartments to rent" and its copy says both lets are apartments.
- **Listing pages now lead with the phrase, not the name.** `searchPhrase(l)` builds it from
  bedrooms, type, purpose, area and furnishing — a blank field is left out, never guessed —
  and it is the `<title>` and H1; the listing's name sits above where it is a real name
  (`isNamed()`). PineCrest has no bedroom count, so it reads "Apartment for rent in Kilimani":
  `beds` is not in the dashboard's `EDITABLE`, so the client cannot fix it there.
  Titles are checked unique at build. **Listing URLs did not change** — they are indexed.
- **`mosaic()`** is the listing head's photographs: lead + four on a desktop (since 2026-12-29 the
  four sit in a row under the lead, because the enquiry card has the right-hand side) (past five are
  `display:none`, so never fetched), a swipe strip with a counter on a phone; every tile and
  "View all" opens the shared lightbox, which now swipes. A photograph and its `-g` crop
  count once. `imagery` (renders) labels the mosaic AND the lightbox counter. The property
  "Photographs and key facts" row is gone — its photographs are at the top and its figures
  are in the spec band; developments keep their per-layout rows.
- Breadcrumbs (`listingTrail()`) feed both the visible trail and `BreadcrumbList`, and go to
  the area's search page where one is written. Footer has a "Popular searches" row; properties
  has `GEN:searches`; listing pages link the search pages they appear on.
- The homepage `<title>` is now "Apartments for Sale in Nairobi" (the broadest phrase); the H1
  is still the client's own headline. The home and properties descriptions read their areas
  and counts off `LISTINGS` (`LISTED_AREAS`) — they used to promise land, commercial space and
  Lavington/Upper Hill/Karen, none of which is listed.

## SEO (all generated — set `BRAND.siteUrl` to the live domain before launch)
- Every page: one `<title>`, one `<h1>`, meta description, `rel=canonical`, robots meta, Open Graph +
  Twitter card with a **1200×630 JPEG share card** (`<cover>-og.jpg`, written by optimize-images).
- JSON-LD on every page: `RealEstateAgent` (organisation, offices, hours, areas served); plus
  `WebSite` (home), `ItemList` (properties, developments), `RealEstateListing` with `Offer` /
  `AggregateOffer` in KES and the residence type, rooms, floor size, amenities (listings),
  and `BreadcrumbList`. Check: every block must `JSON.parse`.
- `sitemap.xml` (every page) and `robots.txt` are rewritten by `build-pages.mjs`.
- Page titles/descriptions for the hand-written pages: `PAGES` in site-data.mjs.

## Branding — making it a client's site
- Name/contact/locations/listings: edit `site-data.mjs`, rebuild.
- Logo: `BRAND.logo` is `null`, so the lockup is `brand_assets/mark.svg` (the house-and-branch
  **traced from their logo**, for dark grounds) + the name in Montserrat; `mark-ink.svg` is the
  light-ground version and must be kept in step with it. Their original raster logo is kept at
  `brand_assets/evolve-pearl-logo.webp`. Favicons: `brand_assets/favicon.svg` (+ PNGs, re-rendered
  by apply-theme).
- Colours: edit `THEME`, run `node scripts/apply-theme.mjs` (rewrites hex, `%23` and rgba literals
  everywhere from `scripts/theme-applied.json`), rebuild, then update `T` in `check-contrast.mjs`.
- Photos: put the client's photos in `brand_assets/stock-source/` under the same names (or edit
  `JOBS` in `optimize-images.mjs`), run `node optimize-images.mjs` (writes webp/avif + 
  `brand_assets/optimized/manifest.json`, which the generator reads for sizes).

## Imagery
- Photos are **the client's own**, from their Facebook page: `brand_assets/stock-source/ivy-*.jpg`
  (8 shots of the LuckInn Ivy apartments, 1440px). Alts describe what the photo shows. No visible
  signage, brand names or people; check new crops on a contact sheet.
- **One exception, by the user's decision: the homepage hero.** Their own photographs top out at
  1440px and read soft at hero size, so the opening picture is a licensed Unsplash skyline —
  `brand_assets/stock-source/nairobi-skyline.jpg`, 1700×1700, cropped from
  photo-1669333490889-194e8f46a766 to keep signage out of frame. It is Nairobi residential
  towers, nothing the client owns, and **nothing on the page claims otherwise**: the band under
  the hero is headed "Featured development" (not "In the picture") and names LuckInn Ivy, which
  is what its spec strip and link are about. If you ever change that photo, keep both true — no
  caption may present a stock image as one of their buildings.
- The homepage build-scrub section sits after the developments showcase, and its footage is
  **generated, not filmed and not the client's**: a 5s AI clip (Kling, supplied by the user) of a
  tower going up — cleared site → crane → concrete frame → glazing → finished building at dusk.
  The source clip is 1280×720 and carries two watermarks (an "AI" badge top-left, "KlingAI 4.0"
  bottom-right), so it is **cropped to 1182×665 at offset (60, 0)** — that crop is what removes
  both; do not re-cut it looser. The 120 frames in `brand_assets/build-frames/` are 960×540 WebP
  q70 (~4.5MB; desktop streams 80 of them, mobile 40), plus `poster.webp` at the crop's own
  1182×665 q82 for the at-rest/no-JS still. The frame is **16:9** — `.build-frame` is
  `aspect-ratio: 1182 / 665` and the stage stacks copy over frame at every width (no two-column
  variant). The building is nobody's real project: the alt text calls it an illustration, and
  the copy states only the terms the client has published off-plan (20% deposit, balance over
  12–24 months) — do not add stages they have not. The frame URLs carry `?v=` in
  **`assets/site.js`** (currently `ep3`, independent of the pages' `ep2`) — bump it when the set
  changes. `scripts/render-build.mjs` (a Three.js tower rendered under headless Chrome) still
  works and is kept as a fallback, but it no longer produces the shipped frames.

## Design system
- Palette. **Light and fresh (2026-12-05): the near-black grounds are gone.** The user asked to
  drop the black vibe, so `primary`/`primaryDeep`/`primaryDarkest` are now a deep garden green
  taken from the olive branch in the firm's logo — not invented, and not a generic mint:
  `forest #24433B` · `deep #1B352E` · `darkest #102320` · `navLink #2F5248` · `ink #1B2A26` ·
  `sage #566B63` · `gold #C3A456` (**dark grounds / decorative only**) · `goldtext #6F5A1C`
  (gold for text on light) · `goldsoft #F5F1E1` · `limestone #EAF0E9` · `paper #F8FBF8`
  (green off-white) · `line #DBE4D9` · `clay #B2C3A6` (dark only) / `claydeep #3F5C4C` /
  `claysoft #EDF3EB`. Light gold `#E8DCA8` is dark-ground only. The champagne gold is the one
  colour sampled straight from their mark — **do not change it**; brass on deep green is what
  keeps this from reading like a template. Token names are inherited misnomers (forest, navy,
  limestone: see tailwind.config.js).
- **Contrast is enforced:** `node scripts/check-contrast.mjs` (token pairs, banned-colour scan with
  a reviewed dark-ground allowlist, per-rule bg+text pairs). Exit code must be 0.
- **Type:** Montserrat (display) + Inter (body), self-hosted, one variable woff2 per subset
  (`assets/fonts.css`, `fetch-fonts.mjs`). Display is light (300) with heavy (800) emphasis — any
  `<em>/<strong>/<b>` in a heading goes 800, never italic (rule in `assets/tw-input.css`).
- **Brand plate:** the lockup hangs on a near-black plate from the top of the header (`.brand-plate`).
- **Homepage opening:** a split hero — **the plate is light now** (2026-12-05): the copy sits on
  `paper` in dark ink with `goldtext` emphasis, and the header uses the generator's third
  variant, **`hero-light`** (transparent bar, dark links) — `hero` is for a DARK hero and would
  put white links on white. The second action is `.btn-line` (dark outline), the light twin of
  `.btn-ghost`; keep the two in step. The hero scrims are **paper gradients, not black** — on
  phones the copy still sits over the picture, so that scrim is heavy (0.96 → 0.46 → 0.9) and
  the photo reads as texture. The spec band under it is `spec--light` on translucent paper.
  The only dark surfaces left are the brand plate, the footer, the build-scrub stage and the
  "Speak to us" band — that is deliberate; don't let more creep back in. The photograph
  (`nairobi-skyline`, `square` shape) in its own column from `lg` (47%, 53% from `xl`). **That split
  is a resolution decision, not only a layout one:** every photograph the client has is 1440px
  square (Facebook's own photo viewer serves no more — don't go looking again), so a full-bleed
  hero was being upscaled ~2.8× on a retina laptop and read soft. That is also why the hero
  photo is now the licensed skyline rather than one of theirs (see Imagery): at 1700px in a
  ~53vw column it renders at ~2.2×. Keep the photo out of full-bleed, and keep the
  `square` shape's richer encoding (webp 88 / avif 62) and its 1700 ladder step. Crops are also
  emitted at the source's own width as well as the ladder widths, so nothing else is upscaled
  either. The desktop scrim only works the edges — the seam into the plate, a little weight
  under the nav — so the skyline reads as daylight; phones keep the full vertical scrim because the copy sits over the picture.
  The h1 is capped to the plate's width. Since the client's own headline went in (2026-12-08,
  "Find your next home. / Make your next investment.") it sets **three** lines from 1024 up and
  two at 768 — measured, and the hero has the room. Re-measure if the headline text changes.
- **Signature: the spec strip** (`.spec`, in `assets/tw-input.css`): a lead line ("FOR SALE IN
  WESTLANDS") over three figures — beds | area | price. On the homepage hero band, under every listing
  hero, and (compact, beds | baths | area) on every card. Keep it to those.
- Shared components (cards, search/filters, the desk card, developments showcase, page heroes, the
  enquiry modal) live in **`assets/components.css`**, plain CSS loaded by every page — not a
  Tailwind layer, because JS-added state classes would be purged.

## Always Do First
- **Invoke the `frontend-design` skill** before writing any frontend code, every session.

## Build steps — run after editing
- After editing `scripts/site-data.mjs` or the generator: `node scripts/build-pages.mjs`.
  **Vercel runs the same two commands from `vercel.json` on every push** (see Hard Rules), so
  keep them in step: a command added here that is not there will work locally and not on the
  live site, and vice versa.
- **Tailwind is precompiled:** `npx tailwindcss -i assets/tw-input.css -o assets/tailwind.css --minify`
  (content = `./*.html`, so run it after the generator).
- **Opacity modifiers must be on Tailwind's scale** (`/5` steps) or bracketed (`/[0.62]`).
- Tailwind **arbitrary values cannot contain spaces**: `rgba(0,27,69,0.6)`.
- **site.js is minified:** `npx terser assets/site.js -c -m -o assets/site.min.js`.
- **Bump `?v=` on changed asset refs.** Currently `?v=ep25` (in the four hand-written pages, and
  `V` in the generator).
- After changing the build-scrub frames: re-cut them from the source clip (crop 1182×665 at
  60,0 → resize 960×540 → WebP q70), then bump the frame `?v=` in `assets/site.js`, the poster
  `src` in `index.html`, and re-minify.

## The dashboard (`dashboard/`) — what the agency edits instead of messaging us
- `DASH_PASSWORD=… node dashboard/server.mjs` → http://localhost:4000. Full notes in
  `dashboard/README.md`. Edits price/status/featured/description, manages photographs with
  automatic resizing, hides and restores listings, and has a Publish button that reruns the
  generator and Tailwind.
- **It never rewrites JavaScript.** Edits land in `scripts/content.json`, which `site-data.mjs`
  merges over the hand-authored `BASE_LISTINGS` (shallow per listing, `alt` merged deeply);
  `removed` hides a slug without deleting it. So `site-data.mjs` stays the readable record and a
  bad edit is one JSON file to fix. **`LISTINGS` is now derived** — edit `BASE_LISTINGS`.
- **Two image folders, merged at build time.** `brand_assets/optimized/` is optimize-images.mjs's;
  `brand_assets/uploads/` is the dashboard's, with its own `manifest.json`. They are separate
  because **optimize-images.mjs deletes every file in its own folder that it did not write** — an
  upload living there would vanish on the next run. `build-pages.mjs` merges both manifests and
  tags each entry with its `dir`; **`imgPath()` now takes the image object, not a slug string**
  (passing a bare slug silently emits `undefined-<w>.webp`).
- Guards: a photo in use cannot be deleted (it names the listing), JOBS photos cannot be deleted
  there at all, the main photo cannot be removed before another is promoted, `/api/listing`
  accepts only the fields the dashboard owns, and uploads are never upscaled.
- **Creating a listing** is in the dashboard: `buildListing()` in `dashboard/server.mjs` fills
  EVERY field the generator dereferences from the handful the form asks for (the generator
  guards almost nothing, so a half-filled listing breaks the build rather than rendering oddly).
  New listings live in `content.json` under `added`, and are edited **in place** there, not
  through the overrides layer — two copies of the same field would drift.
- **A created listing with no cover photo is a DRAFT**: `ready()` in site-data.mjs keeps it off
  the site (`images.cover` is dereferenced unguarded, and a pictureless card looks broken), while
  the dashboard still lists it as "Needs a photograph". Uploading a cover promotes it.
  `/api/listing` therefore has to look in `added` as well as `LISTINGS`, or a draft could never
  be given the photo that would promote it.
- **The type list is long; the filter is short (client's ask, 2026-12-17).** `TYPES` in
  `dashboard/core.mjs` is what the create form's "What it is" menu offers — thirteen now, in a
  Nairobi agent's own words: Apartment, Studio apartment, Penthouse, Maisonette, Townhouse,
  Villa, Bungalow, Mansion, House, Office, Shop, Warehouse, Land. That label is **printed** on
  the card and the listing page. The properties-page **filter** is a different thing and stays
  at the five buckets in `TYPE_FILTERS`: `typeKey()` in build-pages.mjs folds each label into
  one by matching words, so a buyer who picks "Houses & villas" gets the maisonettes and the
  bungalows too, instead of facing five near-identical pills. The filter only offers buckets
  that have stock, so a long type list can never produce a dead option.
  **Add a type and you must give `typeKey()` a word to catch it by**, or it silently files as
  an apartment — a villa would be unfindable under houses and would turn up under apartments.
  Each `TYPES` entry declares its `bucket`, and `core.test.mjs` reads the regexes straight out
  of build-pages.mjs and holds them to it (the two files cannot import each other —
  `.vercelignore` drops `dashboard/` from the deploy, so a test is all there is between them).
  **Order inside `typeKey()` is load-bearing:** "warehouse" and "townhouse" both contain
  "house", so the commercial test runs first. Leave it first.
  A development of houses also stopped being an `ApartmentComplex` in JSON-LD — that test read
  the literal string `'Villas'` and missed every other house type the form can now write.
- **`LOCATION_KEYS` must match `LOCATIONS` in site-data.mjs**, and `core.test.mjs` now checks it
  both ways. Parklands went onto the site on 2026-12-11 and was missed here for six days: the
  form could not offer it, and `buildListing()` falls back to **westlands**, so a Parklands
  listing created in that window would have been filed in the wrong area, with no error.
- **Photographs upload in batches, and one upload writes one record (client's ask + an incident,
  2026-12-17).** The picker and the drop zone take as many files as you like; they go up
  sequentially, sorted by filename (**since 2026-12-28 the server puts each one on the listing as
  it lands**; see "The full sweep" below), and the listing was saved **once** at the end naming only
  what the server confirmed. **The sequence is a correctness requirement.** Each upload writes
  four manifest entries, and both runtimes used to read the whole manifest, resize for several
  seconds, then write it all back — so two overlapping uploads lost one of them entirely. That
  is what broke the site this morning: `content.json` named eight PineCrest photographs against
  a manifest of five, and `img()` throws on a name with no file behind it, so the generator
  refused to build and the fourteenth listing never went live. Reproduced on purpose afterwards
  — three uploads at once, **4 of 12 entries survived**; with the fix, 12 of 12.
  On Cloudflare each photograph is now its own KV record (`photo:<key>`, `PHOTO_PREFIX` in
  core.mjs), which nothing else touches; `uploadsManifest()` assembles the flat manifest on
  demand and `migrateManifest()` moves the old single record across once and deletes it.
  **The committed file is unchanged** — `brand_assets/uploads/manifest.json` is still one flat
  object, because build-pages.mjs reads it. On Node the manifest is that same single file, so
  ingests are queued instead; the queue never holds a rejection, or one bad upload would fail
  every later one. `photoRecords()`/`photoOf()` do the grouping and are covered in core.test.mjs
  against the client's real manifest.
- **A missing gallery frame no longer takes the site down.** `gallery()` drops a frame whose
  image is in no manifest, warns in the build log, and carries on; a gallery with nothing
  usable still throws. The **cover still throws** — it carries the card, the share image and
  the page hero, and a listing without one is a draft by design. Keep that asymmetry.
- **A figure nobody gave is BLANK, never a nought (2026-12-17).** `buildListing()` used to fall
  back to `'0'` for a bedroom or bathroom count and `'—'` for an area. Both are truthy, so
  every guard in the generator written to drop them — `l.beds ? …` — let them straight through
  as if they were real. PineCrest went live with a card reading **"0 BR bedrooms · 0
  bathrooms"**, a Bedrooms row in its table saying 0, JSON-LD telling Google the flat has no
  bedrooms and no bathrooms, and the buyer's guide band advertising **"0 beds in Kilimani at
  KES 160K a month"**. A zero is a claim about the home; a blank is an admission we were not
  told. Two halves to the fix, and both are needed:
  - **core.mjs stores blank blank.** A `0` typed into the box is read as blank too.
  - **build-pages.mjs guards anyway**, for the listings already written and for a client who
    types 0: `given(v)` is "has a digit and is not zero", and `onRequest(cell)` turns a spec
    cell whose figure is `0` into "— bedrooms on request". Only a literal zero is rewritten —
    a cell may legitimately hold no number at all (the commercial strip has one whose note is
    the property type), so an empty cell is left alone.
  **This makes a genuine zero unprintable.** Nothing on the site has one; a studio is the only
  home that could, and it should read "Studio" rather than "0" anyway. Handle that when they
  first list one — `TYPES` now offers Studio apartment, so it can happen.
- **Number words: one list, `numWord()`.** There were two — `WORDS` stopping at Six and `WORD`
  stopping at Ten — and the short one is what put **"undefined home types"** in an `<h2>` on
  two live listing pages: Diamond Ivy has eight layouts and the Syokimau block seven. Two of
  the three call sites were unguarded, and the payment-stages one would have thrown rather than
  printed. `numWord(n, zero)` never returns undefined: past the end of the list it falls back
  to the numeral, which reads fine in a heading. **Do not add a second number-word list.**
- **Hold a button in a variable before you await it.** `e.currentTarget` is only set while
  the event is being dispatched, and dispatch ends at the FIRST await — after that it is null.
  The create form disabled its button, awaited the request, and re-enabled it from
  `e.currentTarget` in the catch; that line threw, so **every failed create left "Create it"
  permanently dead** until the page was reloaded. The client hit it: a rejected price, the
  right error message, and then a button that would not click. The Publish button two functions
  below always did it correctly (`const btn = e.currentTarget`), which is why only this one
  broke. Re-enable in a `finally` — on success the pane is replaced and the button is
  detached, which is harmless. The form also checks the name and price before sending now, and
  focuses the offending box rather than spending a round trip to say so.
- **A thumbnail must ask for a file that exists, and the two runtimes name files differently
  (2026-12-18).** `shot()` in `dashboard/public/app.js` built every thumbnail as
  `/brand_assets/${p.dir}/${key}-${w}.webp`. Two separate faults, both invisible because the
  `<img>` carries `onerror="this.style.visibility='hidden'"` — a broken thumbnail is a blank
  space, never an error, so **the agency had been uploading photographs and seeing empty boxes**:
  - **`dir` vs `base`.** The Node server sends `dir` ('uploads' | 'optimized') and no `base`; the
    Worker keeps uploads in R2 and sends `base` (an absolute URL) and no `dir`. So on a laptop
    thumbnails worked and on the LIVE dashboard every one of the 24 asked for
    `/brand_assets/undefined/…`. `imgPath()` in build-pages.mjs already honoured `base`; the
    dashboard did not. Read `base` first, fall back to `dir`.
  - **The width was a guess.** `(p.widths && p.widths[0]) || 640` always hit the 640 because
    **neither runtime sent `widths` at all**. 640 exists for a landscape and for a `-g` crop, so
    it worked by luck; a 4:5 `-p` crop is emitted at 480/800, so all seven portrait thumbnails
    404'd even after `base` was fixed. Both runtimes now send `widths` straight from the manifest
    and `shot()` takes the smallest. Only `-og` entries lack `widths`, and those are filtered out.
  The lesson is the one already written above about the delete guard: **anything the dashboard
  renders must be assembled from fields BOTH runtimes send.** A field only one of them sends is
  a bug that cannot show up on a laptop.
- **The dashboard is served from `dashboard/public` ONLY.** `[assets] directory = "./public"`, so
  the repo-root `brand_assets/` is unreachable from it — `app.css` masks the brand mark with
  `/brand_assets/mark.svg` and `index.html` points the favicon at `/brand_assets/favicon.svg`,
  and both 404'd on every page load until copies were put in `dashboard/public/brand_assets/`
  (2026-12-18). They are copies: change an original and copy it over again. See the README there.
- **The photo-delete guard reads drafts too.** `LISTINGS` leaves drafts out (`ready()` in
  site-data.mjs keeps a cover-less listing off the site), so the Node server was checking a set
  that excluded them while the Worker checked `[...base, ...added]` and refused. Unreachable
  today — the first upload becomes the cover, so a draft references no photograph — but the two
  runtimes must answer the same question the same way.
- **Prices must reach `priceRange()` in millions.** `BUDGETS` are in millions; `inMillions()`
  divides a `K` figure by 1000. Before the dashboard could create listings everything was in M
  and this never mattered — without it a 250K rental reads as 250M and lands in the top band.
- **`dashboard/core.mjs` is shared by both runtimes** — the listing factory, the field whitelist,
  the slug rules, the image shapes and the signed session cookie. Change a rule there, not in one
  of the two servers, or they drift. `node dashboard/core.test.mjs` covers it (42 checks).
- **`dashboard/worker.mjs` is the same dashboard on Cloudflare, and it is LIVE** at
  **`https://dashboard.evolvepearlestates.co.ke`** (Worker `evolve-pearl-dashboard`,
  deployed with `npx wrangler deploy` from `dashboard/`). **The workers.dev address is retired**
  (2026-12-18): the zone moved to Cloudflare's nameservers, the Worker took a Custom Domain, and
  `workers_dev = false` removed the old URL in a second deploy — deliberately second, so the new
  hostname was proved before the only way in was taken away. The agency signs in on the client's
  own domain now, which is also the last place the dashboard still showed our account's name.
  Cloudflare owns that DNS record; never add a `dashboard` record by hand beside it. Only three things differ from the Node
  server: sharp → the Images binding, disk → KV + R2, spawning the generator → a GitHub commit
  the host builds on push. Bindings, vars and secrets are tabled in `dashboard/README.md`.
  **The bindings are proved** (2026-12-07, first deploy): an upload produces all six crops at
  the same shapes sharp gives — 1080×720, 800×1000, 640×545, 1200×630 — with AVIF beside each
  WebP, so the Images binding is a true swap for sharp; R2 serves them; delete removes all 14
  files; the in-use guard holds.
- **A Publish that changed nothing must commit nothing (2026-12-18).** The client pressed
  Publish and it produced two commits: one entirely EMPTY, and one 40-line diff to
  `manifest.json` with **zero value changes** — the same 32 entries in a different order. Two
  commits and a site rebuild for nothing, and real edits buried in the log. Cause:
  `uploadsManifest()` builds the flat manifest with `Object.assign({}, ...recs)` over a KV list
  whose order is not stable between calls, so the bytes depended on how KV felt that minute.
  Two halves:
  - **`stableJson()` in core.mjs** sorts object keys on the way out, so the bytes depend only
    on the data. Arrays keep their order — `added` and `removed` are ordered. **Both runtimes
    use it** (the Worker's two commits, the Node server's `writeJson`), or a Publish from
    Cloudflare and one from a laptop would diff against each other forever.
  - **`commitFile()` returns `{ unchanged: true }`** instead of writing when the bytes are
    already there. The contents API will happily write identical content and leave an empty
    commit behind. The panel then says "nothing new to save" and "Nothing had changed, so the
    website was left as it is" rather than promising a rebuild that is not coming.
  Both committed files were rewritten in stable order in that commit, so the next Publish is
  already clean; the generator output is byte-for-byte unchanged by the reordering. Guarded in
  `core.test.mjs`, which also asserts the two files on disk stay stable.
- **The dashboard shows the agency nothing about how the site is hosted (2026-12-18).** Publish
  printed `${repo} will rebuild on this push`, so every publish showed the client a GitHub
  owner/name that is the developer's, not theirs — they have no account there and nothing to do
  with it. The failure path was the same leak: the error boundary at the bottom of `fetch()`
  returned `e.message` verbatim, so a failed publish handed the browser a raw GitHub API error
  with the repo path and a docs.github.com link in it. Both now say what the client can act on,
  and the detail goes to the Worker log with `console.error`. The `GitHub <status>` prefix
  stays on the thrown Error because `commitFile()` branches on `GitHub 404` to allow a
  first-time file — only what reaches the browser is rewritten. `core.test.mjs` reads
  worker.mjs as text and holds the line (it cannot import it — that needs a Workers runtime):
  no `out:` string may mention a repo, branch, host or `GITHUB_` var. **Keep the plumbing out
  of anything the dashboard renders.**
- **The photographs are served from `media.evolvepearlestates.co.ke`** (R2 custom domain on the
  client's own zone, since 2026-12-18), not the `pub-….r2.dev` endpoint. Cloudflare's docs call
  that endpoint non-production and rate-limited, and this is a live, indexed site whose every
  listing photograph came from it. **`PUBLIC_MEDIA_BASE` is read at UPLOAD time, not build
  time** — `ingest()` stamps it into each manifest entry as `base` and `imgPath()` renders that
  stored value, so changing the var moves only future uploads. Moving the existing library means
  rewriting `base` in **both** KV (`photo:<key>`) and the committed
  `brand_assets/uploads/manifest.json`, or the dashboard and the build disagree:
  `dashboard/rebase-photos.mjs --from <old> --to <new>` does both, dry-run by default.
  **Verify the new host serves before repointing anything** — all 90 objects the manifest can
  reference were checked, bytes identical, before the 32 entries moved. A freshly attached R2
  custom domain 403s for a minute while it provisions, and reports `ssl_status: pending` for a
  while after it is already serving on the zone's universal certificate.
- **`PUBLIC_MEDIA_BASE` takes no path.** `ingest()` writes the resized files at the **bucket
  root** (`originals/` is the one prefix it uses), so the var is the bucket's own public base and
  nothing more. A trailing `/photos` — which the placeholder had — puts a dead segment into the
  `src` of every uploaded photograph on the live pages.
- **Publish is a commit, and the commit is the build.** It writes `scripts/content.json` and
  `brand_assets/uploads/manifest.json` to `evolve-pearl-estates` through the GitHub contents API
  (two commits, authored by whoever owns `GITHUB_TOKEN`), and Vercel regenerates the pages on
  that push — see Hard Rules for the build config, which is the half of this that lives in the
  repo. Measured end-to-end: an edit was live about 20 seconds after Publish.
- **Both runtimes must write the same `content.json`.** The Node server round-trips the whole
  file, so anything it does not know about survives; the Worker builds the object from KV, which
  starts empty, so a field it does not set is simply dropped. `CONTENT_NOTE` in `core.mjs` is
  there for that reason — the first Publish from Cloudflare lost the file's own note, and
  neither test suite caught it because neither asserts on the shape of what gets committed.
- A manifest entry may carry **`base`**, an absolute URL (the R2 bucket), and `imgPath()` honours
  it — that is what lets the Worker keep photographs out of the repo. Local uploads have no
  `base` and resolve to a repo path exactly as before.
- **`listings.json` is written by the generator** beside the site, because the Worker cannot
  import `site-data.mjs`. It reads `<SITE_URL>/listings.json` to know what is live.
- Before a client relies on it: one shared password, no per-person accounts, no audit trail, and
  Publish commits as whoever owns `GITHUB_TOKEN`.

## Local Server
- `PORT=3002 node serve.mjs`, or the `site` config in `.claude/launch.json`.
  **Ports 3000 and 3001 belong to other projects.** Confirm the title before trusting a result:
  `curl -s http://127.0.0.1:3002/ | grep -o '<title>[^<]*</title>'` must print the BRAND name.

## Verification before claiming done
- `PORT=3002 node verify-pages.mjs` → **ALL CLEAN**, exit 0 (checks every `*.html` in the root).
- `node scripts/check-contrast.mjs` exits 0. **Check the exit code directly, not after a pipe.**
- Leftover guard finds **no files** (`grep -l` exits 1 when clean — that is success):
  `grep -rilE 'blu real|blurealestate|740 777|Instrument Serif|lorem ipsum|KSh |placeholder slot|website template|demo property|sample property|insert property' ./*.html assets/*.css assets/*.js tailwind.config.js`
- Horizontal-scroll audit at 360 / 390 / 768 / 1024 / 1440px on every page.
- Desktop nav (`gap-8 xl:gap-10`): measured **214px** clear of the brand plate at 1024 (no button
  below 1280), and **121px** either side at 1280 with the button. Each dropdown caret costs ~18px
  at 1024; Properties and Developments both carry one (2026-12-17). A longer BRAND name widens the
  plate, and another dropdown caret narrows this again: re-measure after either.
- Test the WhatsApp hand-offs (listing enquiry, viewing booking with date/time, contact form with
  `?intent=&listing=` pre-fill): they build a `wa.me` URL with the message written out.
  `window.open` must not get `'noopener'` as a feature (it returns null).
- Test the properties search: purpose buttons, location/type/beds/**budget** selects, URL params
  (e.g. `properties.html?location=nyali` from the footer), empty state and "Clear filters".
- Test the **homepage search band** (`[data-search-home]`, under the hero): it is a plain GET
  form pointed at properties.html, NOT `[data-search]` — giving it that attribute would make
  the in-place filter rewrite the homepage URL. Check a submission lands on
  `properties.html?purpose=&location=&type=&beds=&budget=` with the defaults stripped, and that
  it still submits with JavaScript off.

## Anti-Generic Guardrails
- **Colors:** never the default Tailwind palette — the THEME tokens only.
- **Shadows:** layered, navy-tinted, low opacity — never flat `shadow-md`; no gold-tinted shadows
  except a gold button's own glow.
- **Typography:** Montserrat display (light + heavy) + Inter body. Body line-height ~1.7.
- **Animations:** only `transform` and `opacity` (plus colour fades). Never `transition-all`.
- **Interactive states:** hover, focus-visible and active on every clickable element. On dark
  grounds the focus ring switches to `#C59332`.
- **Images:** gradient overlay + navy treatment layer.

## Hard Rules
- No "template", "demo", "sample", "example" or placeholder wording in the UI.
- **Nothing invented.** Every listing, price, area, amenity and contact detail must be traceable
  to the client's own channels. If they have not published it, the site leaves it out.
- Do not hand-edit inside `<!-- GEN:… -->` blocks or the generated `listing-*` pages.
- **This branch is the LIVE production site** at `https://evolvepearlestates.co.ke`
  (Vercel project `evolve-pearl-estates-demo` — the project name is pitch-era and misleading;
  the domain it serves is the client's own). It was a non-indexed pitch demo until 2026-12-17.
  **Since 2026-12-07 it builds from a push, not an upload** — the repo is git-connected and the
  **Production Branch is `evolve-pearl-estates`**, not `main` (`main` is the universal demo, so
  do not merge this branch into it). `vercel deploy --prod` from a laptop still works but is no
  longer how the site updates, and reaching for it hides problems in the build:
  - **`vercel.json` holds the build**, because zero-config would not run it. `buildCommand` is
    the generator then Tailwind, in that order (the content glob is `./*.html`);
    `installCommand` is `npm install`; `outputDirectory` is the repo root. `package.json` also
    carries a `vercel-build` script, which on its own was **not** enough — a push built in 354ms
    with no install and no build in the log.
  - **`.vercelignore` applies to git builds too** (the log says so: `Removed 93 ignored files`),
    which is why `scripts/` and `package.json` are no longer in it. The build needs them.
  - Because the output directory is the repo root, that made `/scripts/site-data.mjs` fetchable.
    A `redirects` rule in `vercel.json` sends `/scripts/:path*` home. Nothing in those files is
    secret, but the source of the site is not part of the site.
  - The build must stay a **no-op when nothing was edited**: `node scripts/build-pages.mjs` and
    the Tailwind command, run in a clean clone, reproduce the committed HTML byte for byte.
    Check that after touching the generator, or a Publish will commit an unrelated diff.
  - `PUPPETEER_SKIP_DOWNLOAD=1` is set on the Vercel project: puppeteer is a devDependency for
    `verify-pages.mjs` and the build has no use for a 150MB Chromium.
- **`BRAND.noindex` is `false` and `BRAND.siteUrl` is `https://evolvepearlestates.co.ke`**
  (both since 2026-12-17). For the whole pitch the rule here was the opposite — noindex had to
  stay `true`, because the build carries a real firm's name, logo, photographs, phone number
  and email, and no search engine was allowed to present a `.vercel.app` address as Evolve
  Pearl's own site. Both conditions that rule named are now met, so it is retired. What
  replaces it:
  - `siteUrl` feeds canonicals, Open Graph, every JSON-LD block and sitemap.xml. It must stay
    the client's domain. **Never set it back to a `.vercel.app` address** — that would point
    the whole site's canonicals at a host that is not theirs.
  - Turning `noindex` back on is now a deliberate act of pulling a live business out of Google.
    Do it only if the client asks.
  - **The deployment URL is suppressed by header, not by robots.txt.** `vercel.json` sets
    `X-Robots-Tag: noindex, nofollow` on any host matching `.*\.vercel\.app`, which covers
    preview deployments too. robots.txt cannot do this job: it is one generated file served by
    both hosts, so it is either permissive for both or blocking for both. If you touch that
    rule, check BOTH hosts afterwards — the live domain must have **no** `X-Robots-Tag`, and
    the `.vercel.app` one must still have it. Getting that backwards deindexes the client.
  - **`SITE_URL` in `dashboard/wrangler.toml` must name a host that really serves the build.**
    `baseListingsOf()` throws when it cannot fetch `<SITE_URL>/listings.json`, and that takes
    the entire dashboard down — no listing, editing or publishing. It was held back for the
    whole day the domain existed but had no DNS, and only switched once the new domain returned
    200 with a valid certificate and 14 listings. Check that before changing it, not after.
- **Static assets are cached by `vercel.json`, HTML is not (2026-12-18).** Vercel's default for
  every file was `max-age=0, must-revalidate`, so each CSS, JS, font and image cost a network
  round trip on every repeat visit — measured at ~140-150ms each from here, and worse on a
  Nairobi phone, for a body that comes back empty. Now:
  - `/assets/*` → `max-age=31536000, immutable`. Safe because CSS and JS are always referenced
    with `?v=`, which is part of the browser's cache key, so bumping `V` in the generator is
    what busts them. The fonts carry no `?v=` and need none — those files never change.
    **If you ever reference something in `/assets/` without `?v=`, it is cached for a year.**
  - `/brand_assets/*` → one day, plus `stale-while-revalidate` for thirty. NOT immutable, and
    deliberately: `optimize-images.mjs` rewrites crops under the SAME filenames when a source
    photograph is replaced, so a year-long immutable cache would leave returning buyers looking
    at the old picture. A day of staleness is the price of being able to swap a photo.
  - **HTML keeps `must-revalidate`** — do not cache it. A dashboard Publish has to be visible
    at once, and the pages are the only thing a Publish changes.
- **Do not touch the Vercel project `developer_website`** (`realestate-web-five.vercel.app`) —
  that is the universal demo.
- Do not use `transition-all`.
- Do not put `gold`, light gold or `clay` text on a light ground — use `goldtext`.
- Do not set display emphasis in italic — heavy weight only.
