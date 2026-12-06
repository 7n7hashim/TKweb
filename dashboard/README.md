# The listings dashboard

What the agency uses instead of messaging us when a price changes or a photo needs swapping.

## Running it

```
DASH_PASSWORD=choose-something node dashboard/server.mjs
```

Then open http://localhost:4000. Without `DASH_PASSWORD` it falls back to a default — set a real
one before this is on any host that is not your own machine.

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

## Putting it on Cloudflare

Two things here are Node-specific, and both are contained:

1. **The resize** uses `sharp`, a native binary that will not run in a Worker. It becomes the
   Cloudflare Images binding — same shapes, same widths, the call site is `ingest()`.
2. **Publish** spawns the generator. On Cloudflare it becomes a commit to the repository, with
   the host (Vercel today) building on push. `content.json` and the uploads manifest are already
   the only state, so they are what gets committed; photos themselves belong in R2.

Everything else — auth, the API, the whole interface — is plain HTTP and JSON and moves across
unchanged.

## Still to do before a client relies on it

- Sessions live in memory, so restarting the server signs everyone out. Fine for one user;
  move to a signed cookie or KV before there are several.
- One shared password, no per-person accounts and no audit trail of who changed what.
- No undo beyond "undo my changes" per listing, which reverts to `site-data.mjs` wholesale.
- A created listing gets sensible defaults for the fields the form does not ask for (`about`,
  `features`, `nearby`, `units` for a development). They are empty or derived from the
  description, so those sections on its page are thin until someone fills them in — in
  `content.json` under `added`, or by us.
