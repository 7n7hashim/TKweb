# Why these two files are duplicated here

`app.css` masks `.gate-mark::after` and `.bar-mark` with `/brand_assets/mark.svg`, and
`index.html` points its favicon at `/brand_assets/favicon.svg`. The dashboard is served by the
Worker from **this folder only** (`[assets] directory = "./public"` in wrangler.toml), so the
repo-root `brand_assets/` is not reachable from it — both URLs 404'd on every dashboard page
load, on workers.dev and on the custom domain alike, and the agency saw no logo.

They are copies of `brand_assets/mark.svg` and `brand_assets/favicon.svg` at the repo root.
**If you change either original, copy it here again.** The mark is used as a CSS *mask*, so only
its alpha matters — the gold comes from `background-color`, and the light-ground `mark-ink.svg`
twin is not needed.
