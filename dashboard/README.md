# The listings dashboard

What the agency uses instead of messaging us when a price changes or a photo needs swapping.

## Running it

```
DASH_PASSWORD=choose-something SESSION_SECRET=any-long-random-string node dashboard/server.mjs
```

Then open http://localhost:4000. Without `DASH_PASSWORD` it falls back to a default — set a real
one before this is on any host that is not your own machine. `SESSION_SECRET` is optional
locally; set it and sign-ins survive a restart, leave it and each restart signs you out.

Tests for the rules both runtimes share: `node dashboard/core.test.mjs`.

`PORT=4001` moves it. Ports 3000 and 3001 belong to other projects; 3002 is the site's own server.

## What it does

- **Price and availability** — the price as buyers read it, the figure the budget filter sorts on,
  the status badge, and whether the listing shows among the featured ones on the homepage.
- **Description** — the paragraph on the card, under the heading and in search results.
- **Photographs** — drop one in and it is cropped and resized automatically into every size the
  site serves (3:2 card, 1080:920 gallery, 4:5 portrait), as WebP *and* AVIF, plus the 1200×630
  JPEG that WhatsApp and Facebook show in a link preview. Set which is the main photo, which are
  in the gallery, and write the alt text for each.
- **Add a property** — name and price are the only two things it cannot work out for you;
  everything else has a sensible default you can change afterwards. A new listing stays **off the
  website until it has a photograph** (it shows as "Needs a photograph" in the list), because a
  card with no picture looks broken. Upload a cover and it goes live at the next Publish.
  Listings created here can also be **deleted outright**; the hand-authored ones only hide.
- **Hide a listing** — takes its page and every card off the site without deleting anything. It
  moves to the bottom of the list, and one tap puts it back.
- **Publish** — rebuilds every page and the stylesheet, and shows what each step said.

Nothing is live until Publish. The header counts unpublished changes.

## How it fits the site

The site is *built*, not served: `scripts/build-pages.mjs` generates every page from
`scripts/site-data.mjs`. So the dashboard does not talk to the website at runtime; it changes the
inputs and reruns the build.

- **Edits** go to `scripts/content.json`, which `site-data.mjs` merges *over* the hand-authored
  `BASE_LISTINGS`. Nothing here rewrites JavaScript, so `site-data.mjs` stays the readable source
  of record and a bad edit is one JSON file to fix or delete.
- **Photos** go to `brand_assets/uploads/`, with their own `manifest.json`. They are kept apart
  from `brand_assets/optimized/` deliberately: `optimize-images.mjs` deletes every file in *its*
  folder that it did not write, so an upload living there would vanish on the next run.
  `build-pages.mjs` merges both manifests and each entry carries its own `dir`.
- **Originals** are kept in `brand_assets/uploads/originals/` so a photo can be re-cut later
  without asking the client for it again.

## Guards worth knowing

- A photo still used by a listing cannot be deleted — it says which listing.
- Photos from `optimize-images.mjs`'s own JOBS cannot be deleted here. Those are ours.
- The main photo cannot be taken off a listing until another one is made the main photo.
- `/api/listing` only accepts the fields the dashboard owns, never a blind merge of the request.
- Uploads are capped at 25MB and must actually decode as an image.
- Photos are never upscaled: ladder steps wider than the source are dropped.
- **Photographs go up in batches, one at a time.** The picker and the drop zone both take as
  many files as you like, in one queue for the whole page, sorted by filename. The server puts
  each photograph on its listing as it arrives (`POST /api/photo?listing=<slug>`,
  `attachPhoto()`), so a photograph is never in the library and on no listing, and nothing has
  to be saved at the end. The progress line counts them off; a failure names the file, stays
  written on the listing, and the rest of the batch still goes up.
- **Nothing that finishes on its own may redraw the open form.** `refresh()` redraws the list
  only. A form sends what was touched on it (`form.patch`) and nothing else.
- **Two saves cannot wipe each other.** Every change goes through `changeContent()` in
  `store.mjs`: a row changed since it was read is not overwritten, the change is made again on
  top of it. A photograph that landed while a form was open is kept (`keepUnseen()`).
- **One upload writes one record.** Each upload produces four manifest entries (cover, gallery
  crop, portrait crop, share card). Both runtimes used to read the entire manifest, spend
  several seconds resizing, and write the whole thing back, so two uploads that overlapped lost
  one of them completely. On 2026-12-17 that shipped a `content.json` naming eight PineCrest
  photographs against a manifest holding five, and the site would not build at all. Reproduced
  deliberately afterwards: three uploads at once, 4 of 12 entries survived.
  On Cloudflare each photograph has its own row in D1 (`photos`, see `store.mjs`) that no other
  upload touches, and the flat manifest the generator reads is assembled on demand. On Node the manifest is one file — the
  file the repo commits — so uploads are queued instead. Either way, 12 of 12 survive.

## On Cloudflare

`dashboard/worker.mjs` is the same dashboard as a Worker. It serves the same interface and obeys
the same rules — both runtimes import `dashboard/core.mjs`, so the listing factory, the field
whitelist, the slug rules and the session cookie cannot drift apart.

Three things changed, and only three:

| | Local (`server.mjs`) | Cloudflare (`worker.mjs`) |
|---|---|---|
| Resize | `sharp` | the uploading browser (`prepare()` in `public/app.js`); the **Images** binding if it cannot |
| State | files on disk | **D1** (working state, `store.mjs`) + **R2** (the photographs) |
| Publish | spawns the generator | **commits to GitHub**, the host rebuilds on push |

### Why photographs are never committed

An uploaded photo's manifest entry carries a `base` — the public R2 address. `build-pages.mjs`
honours it, so the built pages link straight to R2 and only two small files are ever committed:
`scripts/content.json` and `brand_assets/uploads/manifest.json`.

### How the Worker knows what is on the site

It cannot import `site-data.mjs` — that is JavaScript in this repo and the Worker runs elsewhere.
So `build-pages.mjs` writes **`listings.json`** beside the site, and the Worker reads
`<SITE_URL>/listings.json` (cached 60s). That is always in step with what is actually deployed,
which a copy taken at deploy time would not be.

### Bindings

Declared in `dashboard/wrangler.toml`. Create them first, then put the D1 id in that file.

| Binding | Kind | What it is for |
|---|---|---|
| `ASSETS` | Assets (`./public`) | the interface — anything that is not `/api/*` |
| `IMAGES` | Images | checks the sizes the browser sends (free), and resizes when it sent none (5,000 a month free) |
| `MEDIA` | R2 bucket | every resized photo, plus `originals/`. **Needs public read** (or a custom domain) at `PUBLIC_MEDIA_BASE`, because the live pages link straight to it |
| `STATS` | D1 database `evolve-pearl-stats` | the edit layer and the photo library between publishes (`store.mjs`), and the visitor counts (`stats.mjs`). Schema in `migrations/`. In KV until 2026-12-27; the old namespace is an untouched backup |

```
npx wrangler r2 bucket create evolve-pearl-media
npx wrangler d1 create evolve-pearl-stats
npx wrangler d1 migrations apply evolve-pearl-stats --remote
```

### Variables (`[vars]` in wrangler.toml — not secret)

| Name | What it is |
|---|---|
| `SITE_URL` | where the built site lives; the Worker reads `listings.json` from it |
| `PUBLIC_MEDIA_BASE` | the public base for the R2 bucket, with **no path** — the resized files are written at the bucket root. Written into every uploaded photo's manifest entry and becomes the `src` on the live pages, so it must be reachable from anywhere. **Use an R2 custom domain**, as this one does since 2026-12-18 (`media.evolvepearlestates.co.ke`): `wrangler r2 bucket domain add <bucket> --domain <host> --zone-id <id>`. The `https://pub-….r2.dev` base that `wrangler r2 bucket dev-url enable` returns is fine for a first test, but Cloudflare's docs say it "is intended for non-production traffic" and "should only be used for development purposes" — don't ship on it. **Changing this var only affects the NEXT upload**; everything already uploaded keeps the host stamped into its manifest entry, so use `rebase-photos.mjs` to move the existing library |
| `GITHUB_REPO` | `owner/name` the Publish button commits to |
| `GITHUB_BRANCH` | the branch it commits to (`evolve-pearl-estates`) |

### Secrets (`wrangler secret put <NAME>` — never in the file)

| Name | What it is |
|---|---|
| `DASH_PASSWORD` | what the agency types to sign in |
| `SESSION_SECRET` | a long random string that signs the session cookie. Changing it signs everyone out |
| `GITHUB_TOKEN` | a **fine-grained** token scoped to `GITHUB_REPO` only, with **Contents: read & write**. Nothing else |

```
npx wrangler secret put DASH_PASSWORD
npx wrangler secret put SESSION_SECRET
npx wrangler secret put GITHUB_TOKEN
npx wrangler deploy
```

### Sessions

A Worker has no shared memory — each request may reach a different isolate. So the cookie carries
its own proof, `<expiry>.<HMAC(expiry)>`, which any isolate can check with `SESSION_SECRET`.
Twelve hours, `HttpOnly`, `Secure`, `SameSite=Strict`. The local server now uses the same code,
so sign-ins survive a restart there too.

### What is tested and what is not

Two suites, both runnable here:

```
node dashboard/core.test.mjs     # 42 checks — the rules both runtimes share
node dashboard/worker.test.mjs   # 28 checks — the Worker's HTTP surface, against fake bindings
```

`core` covers the listing factory, the slug rules, the shape table and the session cookie,
including forged signatures, tampered expiries and expired tokens. `worker` runs the real
Worker against fakes for D1 (real SQL on `node:sqlite`), R2, the site's `listings.json` and the GitHub contents API — so
routing, auth, the field whitelist, draft handling and **the exact commit Publish makes** are
all proved: two files, valid base64, right branch, no photographs.

**The bindings themselves are not tested.** Images, R2, D1 and a real GitHub token need a
Cloudflare account, so the first deploy is where those are proved. Expect to iterate once on
`PUBLIC_MEDIA_BASE` in particular — the bucket has to be publicly readable, or every photograph
on the live site 404s.

## Still to do before a client relies on it

- One shared password, no per-person accounts and no audit trail of who changed what.
- Publish commits as whoever owns `GITHUB_TOKEN`, so the history says the token's owner made
  every change, not the person who actually did.
- No undo beyond "undo my changes" per listing, which reverts to `site-data.mjs` wholesale.
- A created listing gets sensible defaults for the fields the form does not ask for (`about`,
  `features`, `nearby`, `units` for a development). They are empty or derived from the
  description, so those sections on its page are thin until someone fills them in — in
  `content.json` under `added`, or by us.
