#!/usr/bin/env node
/* Repoint every uploaded photograph at a new public media host.
 *
 * WHY THIS EXISTS. `ingest()` stamps PUBLIC_MEDIA_BASE into each manifest entry as `base` at
 * UPLOAD time, and `imgPath()` in build-pages.mjs renders that value straight into the `src` of
 * every photograph on the live pages. So changing the var in wrangler.toml only affects the NEXT
 * upload — every photograph already in the library keeps pointing at the old host until the
 * stored `base` is rewritten. That has to happen in BOTH places or the two disagree:
 *
 *   1. KV, under `photo:<key>` — what the dashboard reads and what the next Publish commits.
 *   2. brand_assets/uploads/manifest.json — what build-pages.mjs reads on Vercel right now.
 *
 * ORDER MATTERS. Attach and verify the new host FIRST. Rewriting to a host that does not serve
 * yet breaks every photograph on a live, indexed site.
 *
 * Usage, from dashboard/:
 *   node rebase-photos.mjs --from https://pub-xxxx.r2.dev --to https://media.example.com
 *   node rebase-photos.mjs --from ... --to ... --apply
 *
 * Without --apply it only reports. It never touches a bucket, only the addresses stored for it,
 * so a wrong run is undone by running it again the other way round.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { stableJson } from './core.mjs';

const arg = (n) => { const i = process.argv.indexOf(n); return i > -1 ? process.argv[i + 1] : null; };
const from = (arg('--from') || '').replace(/\/$/, '');
const to = (arg('--to') || '').replace(/\/$/, '');
const apply = process.argv.includes('--apply');
const MANIFEST = '../brand_assets/uploads/manifest.json';

if (!from || !to) { console.error('Need --from <url> and --to <url>.'); process.exit(1); }
if (!/^https:\/\//.test(to)) { console.error('--to must be https://.'); process.exit(1); }
if (from === to) { console.error('--from and --to are the same.'); process.exit(1); }

const nsId = (readFileSync('wrangler.toml', 'utf8').match(/\[\[kv_namespaces\]\][\s\S]*?id\s*=\s*"([^"]+)"/) || [])[1];
if (!nsId) { console.error('No KV namespace id in wrangler.toml.'); process.exit(1); }
const wrangler = (...a) => execFileSync('npx', ['wrangler', ...a], { encoding: 'utf8', maxBuffer: 1 << 26 });

/* --- 1. the live library in KV --- */
const keys = JSON.parse(wrangler('kv', 'key', 'list', '--namespace-id', nsId, '--remote'))
  .map((k) => k.name).filter((n) => n.startsWith('photo:'));

let kvChanged = 0, kvEntries = 0, skipped = 0;
for (const name of keys) {
  const rec = JSON.parse(wrangler('kv', 'key', 'get', name, '--namespace-id', nsId, '--remote'));
  let touched = false;
  for (const [entry, v] of Object.entries(rec)) {
    kvEntries++;
    if (v && v.base === from) { v.base = to; touched = true; }
    else if (v && v.base && v.base !== to) { skipped++; console.warn(`  ! ${entry} has an unexpected base: ${v.base}`); }
  }
  if (!touched) continue;
  kvChanged++;
  console.log(`${apply ? 'rewrote' : 'would rewrite'}  ${name}`);
  if (apply) {
    const tmp = join(mkdtempSync(join(tmpdir(), 'rebase-')), 'rec.json');
    writeFileSync(tmp, JSON.stringify(rec));
    wrangler('kv', 'key', 'put', name, '--namespace-id', nsId, '--remote', '--path', tmp);
  }
}

/* --- 2. the committed manifest the site builds from --- */
const man = JSON.parse(readFileSync(MANIFEST, 'utf8'));
let fileChanged = 0;
for (const v of Object.values(man)) if (v && v.base === from) { v.base = to; fileChanged++; }
if (apply && fileChanged) writeFileSync(MANIFEST, stableJson(man));

console.log(`\nKV: ${kvChanged}/${keys.length} records, ${kvEntries} entries scanned${skipped ? `, ${skipped} with an unexpected base` : ''}`);
console.log(`manifest.json: ${fileChanged} entries${apply && fileChanged ? ' (written)' : ''}`);
if (!apply) console.log('\nDry run. Re-run with --apply to write, then commit the manifest and Publish.');
else console.log('\nNow commit brand_assets/uploads/manifest.json so the site rebuilds with the new host.');
