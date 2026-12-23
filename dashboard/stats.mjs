/* Visitor counts for the website (client's ask, 2026-12-24: "a tab that shows the visitors in a
   day or the visitors total numbers over a period of time").

   How it counts:
     - Every page of the website sends one beacon to POST /hit on this Worker as it loads
       (assets/site.js). Only the live domain counts: the beacon carries the page's own URL and
       anything not on evolvepearlestates.co.ke (the .vercel.app deployment, a laptop) is dropped.
     - A page view adds one to (day, page) in `views`.
     - A visitor is one row in `visitors` for that day, keyed by
       SHA-256(secret | day | IP | browser). The day is part of the hash, so the same person on two
       days gives two unrelated ids, and the IP address itself is never written anywhere.
       No cookie is set and nothing is stored in the visitor's browser.
     - Search-engine crawlers and link previews are not people, so a user agent that says it is a
       bot is not counted. Most of them run no JavaScript and never send the beacon anyway.
   "Days" are Nairobi days (UTC+3, no daylight saving), so "today" turns over at midnight there. */

export const SITE_HOST = 'evolvepearlestates.co.ke';
const BOT = /bot|crawl|spider|slurp|facebookexternalhit|whatsapp|preview|headless|lighthouse|pingdom|monitor|curl|wget|python|axios|node-fetch/i;

export const isBot = (ua) => !ua || BOT.test(ua);

/** The Nairobi calendar day of a moment, as YYYY-MM-DD. */
export const dayOf = (ms = Date.now()) => new Date(ms + 3 * 3600e3).toISOString().slice(0, 10);

/** The page a beacon names, cut down to a path we are willing to store, or null to drop it. */
export function pageOf(raw) {
  let u;
  try { u = new URL(String(raw || '')); } catch { return null; }
  if (u.hostname !== SITE_HOST && u.hostname !== `www.${SITE_HOST}`) return null;
  let p = u.pathname.replace(/\/index\.html$/, '/').replace(/\.html$/, '');
  if (!/^\/[a-z0-9\-/]*$/.test(p) || p.length > 120) return null;
  return p || '/';
}

async function visitorId(secret, day, ip, ua) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(`${secret}|${day}|${ip}|${ua}`));
  return [...new Uint8Array(bytes).slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** POST /hit — public, called by every page of the website. Always answers 204. */
export async function recordHit(req, env) {
  const ua = req.headers.get('user-agent') || '';
  if (!env.STATS || isBot(ua)) return;
  const page = pageOf(await req.text().catch(() => ''));
  if (!page) return;
  const day = dayOf();
  const ip = req.headers.get('cf-connecting-ip') || '';
  const id = await visitorId(env.SESSION_SECRET || '', day, ip, ua);
  await env.STATS.batch([
    env.STATS.prepare('INSERT INTO views (day, path, n) VALUES (?1, ?2, 1) ON CONFLICT (day, path) DO UPDATE SET n = n + 1').bind(day, page),
    env.STATS.prepare('INSERT OR IGNORE INTO visitors (day, id) VALUES (?1, ?2)').bind(day, id),
  ]);
}

/** Fill the days nobody came with zeros, newest last. */
export function series(rows, days, today = dayOf()) {
  const by = Object.fromEntries(rows.map((r) => [r.day, r]));
  const out = [];
  const t = Date.parse(`${today}T00:00:00Z`);
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date(t - i * 86400e3).toISOString().slice(0, 10);
    out.push({ day: d, visitors: (by[d] && by[d].visitors) || 0, views: (by[d] && by[d].views) || 0 });
  }
  return out;
}

export const RANGES = [7, 30, 90, 365];

/** GET /api/stats?days=N — signed-in only. */
export async function readStats(env, days) {
  if (!env.STATS) return { unavailable: true };
  const n = RANGES.includes(days) ? days : 30;
  const today = dayOf();
  const from = new Date(Date.parse(`${today}T00:00:00Z`) - (n - 1) * 86400e3).toISOString().slice(0, 10);
  const [v, p, pages, first] = await env.STATS.batch([
    env.STATS.prepare('SELECT day, COUNT(*) AS visitors FROM visitors WHERE day >= ?1 GROUP BY day').bind(from),
    env.STATS.prepare('SELECT day, SUM(n) AS views FROM views WHERE day >= ?1 GROUP BY day').bind(from),
    env.STATS.prepare('SELECT path, SUM(n) AS views FROM views WHERE day >= ?1 GROUP BY path ORDER BY views DESC LIMIT 12').bind(from),
    env.STATS.prepare('SELECT MIN(day) AS day FROM views'),
  ]);
  const merged = {};
  for (const r of v.results) (merged[r.day] ||= { day: r.day }).visitors = r.visitors;
  for (const r of p.results) (merged[r.day] ||= { day: r.day }).views = r.views;
  const s = series(Object.values(merged), n, today);
  return {
    days: n, today, since: (first.results[0] || {}).day || null,
    series: s,
    totals: { visitors: s.reduce((a, d) => a + d.visitors, 0), views: s.reduce((a, d) => a + d.views, 0) },
    pages: pages.results.map((r) => ({ path: r.path, views: r.views })),
  };
}
