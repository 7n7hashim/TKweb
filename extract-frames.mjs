/* Build-scrub frames.
 *
 * Writes the WebP stills that index.html's pinned "Buy as it rises" section scrubs with
 * scroll (see assets/site.js). Frames, not a <video>, so there is no seek stutter and no
 * HTTP Range dependency.
 *
 * Source: a clip of a residential tower under construction — Pexels 34802604, free to use,
 * kept at brand_assets/video of a tower being built.mp4 (gitignored; the frames are what
 * the site ships). It is stock footage, not the client's building, and the page labels it
 * as such.
 *
 * The clip tilts DOWN the tower, so it is reversed here: scrolling the page climbs the
 * tower from the hoarding at its base to the crane over its roof.
 *
 * Needs ffmpeg (brew install ffmpeg) and sharp.
 *   node extract-frames.mjs
 */
import { mkdir, rm, readdir } from 'node:fs/promises';
import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { tmpdir } from 'node:os';
import sharp from 'sharp';

const run = promisify(execFile);
const ROOT = dirname(fileURLToPath(import.meta.url));
const VIDEO = join(ROOT, 'brand_assets', 'video of a tower being built.mp4');
const OUT = join(ROOT, 'brand_assets', 'build-frames');

const N = 120;              // source frames written
const W = 660, H = 880;     // 3:4 — the portrait frame the section renders
const CROP = '2160:2880:0:480';  // 3:4 window on the 2160x3840 source
const QUALITY = 68;         // ~42 KB a frame; the set is lazy-loaded and subsampled

const main = async () => {
  const stage = join(tmpdir(), 'build-frames-stage');
  await rm(stage, { recursive: true, force: true });
  await mkdir(stage, { recursive: true });
  await mkdir(OUT, { recursive: true });

  const { stdout } = await run('ffprobe', ['-v', 'error', '-select_streams', 'v:0',
    '-show_entries', 'stream=duration', '-of', 'csv=p=0', VIDEO]);
  const duration = parseFloat(stdout.trim());
  console.log(`source: ${duration.toFixed(2)}s`);

  await run('ffmpeg', ['-v', 'error', '-y', '-i', VIDEO,
    '-vf', `crop=${CROP},scale=${W}:${H},reverse,fps=${N}/${duration}`,
    '-frames:v', String(N), join(stage, 'f-%03d.png')]);

  const pngs = (await readdir(stage)).filter((f) => f.endsWith('.png')).sort();
  if (pngs.length < N) throw new Error(`ffmpeg produced ${pngs.length} frames, expected ${N}`);

  for (let i = 0; i < N; i++) {
    const name = `frame-${String(i).padStart(3, '0')}.webp`;
    await sharp(join(stage, pngs[i])).webp({ quality: QUALITY, effort: 5 }).toFile(join(OUT, name));
    if (i % 20 === 0 || i === N - 1) console.log(`  ${name}`);
  }
  await rm(stage, { recursive: true, force: true });
  console.log(`Done: ${N} frames (${W}x${H}) in brand_assets/build-frames/`);
};

main().catch((e) => { console.error(e.message || e); process.exit(1); });
