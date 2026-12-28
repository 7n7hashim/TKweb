/* The dashboard's browser half. Talks to dashboard/server.mjs over JSON; no framework,
   because the whole thing is one list and one form and it should load instantly on a phone. */
(() => {
  const $ = (s, r = document) => r.querySelector(s);
  const gate = $('[data-gate]'), app = $('[data-app]');
  let data = { listings: [], removed: [], photos: [] };
  /* libwebp's own defaults at the quality the site uses (78); the converter needs every field. */
  const WEBP_OPTIONS = { quality: 78, target_size: 0, target_PSNR: 0, method: 4, sns_strength: 50, filter_strength: 60,
    filter_sharpness: 0, filter_type: 1, partitions: 0, segments: 4, pass: 1, show_compressed: 0, preprocessing: 0,
    autofilter: 0, partition_limit: 0, alpha_compression: 1, alpha_filtering: 1, alpha_quality: 100, lossless: 0, exact: 0,
    image_hint: 0, emulate_jpeg_size: 0, thread_level: 0, low_memory: 0, near_lossless: 100, use_delta_palette: 0, use_sharp_yuv: 0 };
  const LOC_LABEL = (k) => k.replace(/-/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  let current = null;        // slug being edited
  let dirty = new Set();     // slugs changed since the last publish

  /* ---------- plumbing ---------- */
  // must match FORM_VERSION in core.mjs; the server refuses a save from an older copy of this page
  const FORM_VERSION = '2';
  const api = async (path, body, method = 'POST') => {
    const res = await fetch('/api' + path, body === undefined
      ? { method: 'GET' }
      : { method, headers: { 'content-type': 'application/json', 'x-dash-form': FORM_VERSION }, body: JSON.stringify(body) });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(out.error || `Something went wrong (${res.status}).`);
    return out;
  };

  let toastTimer;
  const toast = (msg, tone = 'good') => {
    const t = $('[data-toast]');
    t.textContent = msg; t.dataset.tone = tone; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, 4200);
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const markDirty = (slug) => {
    dirty.add(slug);
    const p = $('[data-pending]');
    p.hidden = false;
    p.textContent = `${dirty.size} change${dirty.size === 1 ? '' : 's'} not yet on the website`;
  };
  const clearDirty = () => { dirty.clear(); $('[data-pending]').hidden = true; };

  /* ---------- sign in ---------- */
  $('[data-login]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('[data-login-error]');
    err.hidden = true;
    try {
      await api('/login', { password: new FormData(e.target).get('password') });
      gate.hidden = true; app.hidden = false;
      await load();
    } catch (ex) { err.textContent = ex.message; err.hidden = false; }
  });

  $('[data-logout]').addEventListener('click', async () => {
    await api('/logout', {});
    app.hidden = true; gate.hidden = false;
  });

  /* ---------- load ---------- */
  // `url` comes from the server: the website is on a different address from this dashboard
  const viewLink = (l) => `<a class="ghost" href="${esc(l.url)}" target="_blank" rel="noopener">View on the site</a>`;

  async function load() {
    data = await api('/listings');
    renderList();
    if (current) renderOne(current); else $('[data-pane]').innerHTML = '<p class="empty">Choose a property from the list.</p>';
  }

  /* ON A PHONE THE LIST SITS ABOVE THE PANE. The layout is one column below 900px, so the pane
     starts under every listing — 2,100px down with 19 of them — and tapping "Add a property"
     or a listing changed nothing the client could see. He reported the button as dead
     (2026-12-21). So a tap that opens something in the pane also scrolls to it, clear of the
     sticky bar, and the pane carries a way back to the list. Desktop shows both side by side
     and is left alone. */
  const stacked = () => !window.matchMedia('(min-width: 900px)').matches;
  function scrollClear(el) {
    const bar = $('.bar');
    const top = el.getBoundingClientRect().top + window.scrollY - (bar ? bar.offsetHeight : 0) - 8;
    window.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
  }
  function revealPane() { if (stacked()) scrollClear($('[data-pane]')); }
  const BACK = '<button type="button" class="back-btn" data-back>All properties</button>';

  function renderList() {
    const drafts = data.listings.filter((l) => l.draft).length;
    $('[data-count]').textContent = `${data.listings.length - drafts} live${drafts ? `, ${drafts} to finish` : ''}`;
    $('[data-list]').innerHTML = data.listings.map((l) => `
      <li><button type="button" data-open="${esc(l.slug)}" aria-current="${l.slug === current}">
        <em class="${l.draft ? 'draft-tag' : ''}">${l.draft ? 'Needs a photograph' : (l.kind === 'development' ? 'Development' : 'Property') + (l.edited ? ' · edited' : '')}</em>
        <strong>${l.position ? `<b class="pos" aria-label="Position ${l.position}">${l.position}</b>` : ''}${esc(l.name)}</strong>
        <span>${esc(l.price && l.price.label || '')}</span>
      </button></li>`).join('') +
      data.removed.map((slug) => `
      <li><button type="button" data-show="${esc(slug)}">
        <em class="hidden-tag">Hidden from the website</em>
        <strong>${esc(slug)}</strong>
        <span>Tap to put it back</span>
      </button></li>`).join('');
  }

  const unitRowHtml = (u, purpose) => `
          <div class="unit-row" data-unit-row>
            <label class="field"><span>Type</span><input data-u="name" value="${esc(u.name || '')}" placeholder="2 bedroom, all en-suite" /></label>
            <label class="field"><span>Size</span><input data-u="size" value="${esc(u.size || '')}" placeholder="1,335 sqft" /></label>
            <label class="field"><span>${purpose === 'rent' ? 'Rent a month' : 'Price'}</span><input data-u="price" value="${esc(u.price || '')}" placeholder="${purpose === 'rent' ? '120,000' : '8.6M'}" /></label>
            <button type="button" class="ghost unit-del" data-unit-del aria-label="Remove this unit type">Remove</button>
          </div>`;

  /* ---------- the editor for one listing ---------- */
  function renderOne(slug) {
    const l = data.listings.find((x) => x.slug === slug);
    if (!l) { current = null; return load(); }
    current = slug;

    const gallery = (l.images && l.images.gallery) || [];
    const roles = { cover: 'Main photo', portrait: 'Tall photo', hero: 'Page banner' };
    const assigned = [];
    for (const r of ['cover', 'portrait', 'hero']) if (l.images && l.images[r]) assigned.push([l.images[r], roles[r]]);
    for (const k of gallery) assigned.push([k, 'In the gallery']);

    $('[data-pane]').innerHTML = `${BACK}
      <div class="head">
        <div>
          <h2>${esc(l.name)}</h2>
          <p>${esc(l.type)} · ${esc(l.address)} · reference ${esc(l.ref)}</p>
        </div>
        <div class="head-actions">
          ${l.draft ? '' : l.url ? viewLink(l) : '<button type="button" class="ghost" data-check-live>Not on the site yet</button>'}
          ${l.edited && !l.mine ? '<button type="button" class="ghost" data-revert>Undo my changes</button>' : ''}
          ${l.draft ? '' : '<button type="button" class="danger" data-hide>Hide from the website</button>'}
          ${l.mine ? '<button type="button" class="danger" data-delete>Delete for good</button>' : ''}
        </div>
      </div>
      ${l.draft ? `<div class="draft-note"><div><strong>Not on the website yet.</strong>
        Add a photograph below and press Save — it goes live at the next Publish. Until then
        nobody can see it.</div></div>` : ''}

      ${l.mine ? `<section class="card">
        <h3>Name</h3>
        <p class="hint">The name on the property&rsquo;s card. The page&rsquo;s web address does not change, so links you have already sent keep working.</p>
        <input data-f="name" value="${esc(l.name)}" maxlength="90" aria-label="Name" />
      </section>

` : ''}      <section class="card">
        <h3>Price and availability</h3>
        <p class="hint">This is what shows on the card, the search results and the top of the property's own page.</p>
        <div class="grid three">
          <label class="field"><span>Price shown</span>
            <input data-f="price.label" value="${esc(l.price && l.price.label || '')}" placeholder="From KES 18.2M" />
            <small>Exactly as buyers should read it.</small>
          </label>
          <label class="field"><span>Figure</span>
            <input data-f="price.num" value="${esc(l.price && l.price.num || '')}" placeholder="18.2" inputmode="decimal" />
            <small>Numbers only — this is what the budget filter sorts on.</small>
          </label>
          <label class="field"><span>Unit</span>
            <select data-f="price.unit">
              ${['M', 'K', ''].map((u) => `<option value="${u}" ${((l.price && l.price.unit) || '') === u ? 'selected' : ''}>${u === 'M' ? 'Millions (M)' : u === 'K' ? 'Thousands (K)' : 'None'}</option>`).join('')}
            </select>
          </label>
        </div>
        <div class="grid three" style="margin-top:14px">
          <label class="field"><span>Position <em class="opt">optional</em></span>
            <input data-f="position" value="${l.position || ''}" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="Newest first" />
            <small>1 shows first on the website, then 2, 3… Blank goes by newest.</small>
          </label>
          <label class="field"><span>Status</span>
            <input data-f="status" value="${esc(l.status)}" placeholder="Ready to occupy" />
            <small>The badge on the photograph.</small>
          </label>
          <div class="field"><span>On the homepage</span>
            <label class="check"><input type="checkbox" data-f="featured" ${l.featured ? 'checked' : ''} /> Show this among the featured properties</label>
          </div>
        </div>
        <div class="grid three" style="margin-top:14px">
          <label class="field"><span>Where it is</span>
            <select data-f="location">${((data.options || {}).locations || []).map((k) => `<option value="${k}"${k === l.location ? ' selected' : ''}>${esc(LOC_LABEL(k))}</option>`).join('')}</select>
            <small>The area it is filed under on the website and in the search.</small>
          </label>
          ${l.inDevelopments === null ? '' : `<div class="field"><span>On the Developments page</span>
            <label class="check"><input type="checkbox" data-f="inDevelopments" ${l.inDevelopments ? 'checked' : ''} /> Show this under Developments too</label>
            <small>For a new building or project. It stays under Properties as well.</small>
          </div>`}
          ${l.purpose === 'rent'
            ? `<label class="field"><span>Furnishing</span>
            <select data-f="furnished">${[['', 'Not set'], ['furnished', 'Furnished'], ['unfurnished', 'Unfurnished']].map(([v, t]) => `<option value="${v}"${(l.furnished || '').toLowerCase() === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
            <small>The website menu&rsquo;s Furnished or Unfurnished. Not set: we go by the write-up.</small>
          </label>`
            : `<label class="field"><span>Ready or off plan</span>
            <select data-f="stage">${[['', 'Not set'], ['ready', 'Ready'], ['offplan', 'Off plan']].map(([v, t]) => `<option value="${v}"${(l.stage || '') === v ? ' selected' : ''}>${t}</option>`).join('')}</select>
            <small>The website menu&rsquo;s Ready or Off plan. Not set: we go by the status.</small>
          </label>`}
        </div>
      </section>

      <section class="card">
        <h3>Headline</h3>
        <p class="hint">The big heading at the top of the property&rsquo;s page, and the first words of its Google result. Leave it blank and we write one from the bedrooms, type and area.</p>
        <input data-f="title" value="${esc(l.title || '')}" maxlength="110" placeholder="Syokimau studio, 1, 2, 3 and 4 bedroom apartments for sale" />
      </section>

      <section class="card">
        <h3>Also available</h3>
        <p class="hint">A line on the property&rsquo;s card, under the type and area: &ldquo;Also available: &hellip;&rdquo;. Type only what comes after the colon. Leave it blank and we write it from the unit types, when there are two or more sizes.</p>
        <input data-f="alsoAvailable" value="${esc(l.alsoAvailable || '')}" maxlength="60" placeholder="1, 2, 3 &amp; 4 bedrooms" />
      </section>

      <section class="card">
        <h3>Description</h3>
        <p class="hint">Paste the full write-up. The first line is the summary shown on the card and in Google; every line after it becomes a paragraph on the property's page.</p>
        <textarea data-f="intro" rows="12">${esc([l.intro, ...(l.about || [])].filter(Boolean).join('\n\n'))}</textarea>
      </section>

      <section class="card">
        <h3>Amenities</h3>
        <p class="hint">One per line, for example "Borehole" or "Backup generator". Bullets and ticks pasted from an advert are tidied away.</p>
        <textarea data-f="amenities" rows="8" placeholder="Backup generator&#10;Borehole&#10;Ample parking">${esc((l.amenities || []).join('\n'))}</textarea>
      </section>
${l.units ? `
      <section class="card">
        <h3>Unit types</h3>
        <p class="hint">For a building with more than one kind of home. Each row shows on the page as one line of a table. Leave it empty for a single home.</p>
        <div class="units" data-units>
          ${(l.units.length ? l.units : [{}]).map((u) => unitRowHtml(u, l.purpose)).join('')}
        </div>
        <button type="button" class="ghost" data-unit-add>Add a unit type</button>
      </section>
` : ''}
      <section class="card">
        <h3>Photographs</h3>
        <p class="hint">Drop a photo in and it is resized for phones, tablets and desktops automatically. Describe each one — that text is read aloud to people using a screen reader, and Google reads it too.</p>
        <div class="shots">
          ${assigned.map(([key, role]) => shot(key, role, l)).join('') || '<p class="empty">No photographs on this listing yet.</p>'}
        </div>

        <div class="drop" data-drop>
          <strong>Add photographs</strong>
          <p>Drag them here, or choose them. JPEG or PNG, as large as you have — pick as many as you like in one go.</p>
          <label class="ghost">Choose photographs<input type="file" accept="image/*" multiple data-file /></label>
          <p class="hint" data-progress hidden></p>
        </div>
      </section>

      <div class="head-actions" style="margin-top:22px">
        <button type="button" class="primary" data-save>Save changes</button>
      </div>`;

    wire(l);
  }

  const shot = (key, role, l) => {
    const p = data.photos.find((x) => x.key === key) || { dir: 'optimized' };
    // The SMALLEST crop that was actually emitted. `widths` comes straight from the manifest
    // ([640,1080,1600] for a landscape, [480,800] for a 4:5 portrait), so a thumbnail can only
    // ask for a file that exists. Both runtimes now send it; before they did, this fell back to
    // a hardcoded 640, which no `-p` crop has — all seven portrait thumbnails 404'd.
    const w = (Array.isArray(p.widths) && p.widths.length ? Math.min(...p.widths) : 640);
    // THE TWO RUNTIMES DESCRIBE A PHOTOGRAPH DIFFERENTLY, AND THIS HAS TO READ BOTH.
    // Cloudflare keeps uploads in R2 and sends `base` (an absolute URL) with no `dir`; the Node
    // server keeps them on disk and sends `dir` ('uploads' | 'optimized') with no `base`. This
    // line only understood `dir`, so on the LIVE dashboard every uploaded photograph asked for
    // /brand_assets/undefined/<key>-640.webp, 404'd, and was hidden by the onerror below — the
    // agency saw empty boxes and no error. imgPath() in build-pages.mjs honours `base` the same
    // way; keep the two in step.
    const src = p.base
      ? `${p.base}/${esc(key)}-${w}.webp`
      : `/brand_assets/${p.dir || 'optimized'}/${esc(key)}-${w}.webp`;
    return `<figure class="shot" data-shot="${esc(key)}">
      <img src="${src}" alt="" loading="lazy" onerror="this.style.visibility='hidden'" />
      <div class="shot-body">
        <span class="shot-role">${esc(role)}</span>
        <span class="shot-key">${esc(key)}</span>
        <textarea data-alt="${esc(key)}" placeholder="What is in this photograph?">${esc((l.alt || {})[key] || '')}</textarea>
        <div class="shot-tools">
          <button type="button" data-role-set="cover" data-key="${esc(key)}" aria-pressed="${l.images && l.images.cover === key}">Main</button>
          <button type="button" data-role-set="gallery" data-key="${esc(key)}" aria-pressed="${(l.images && l.images.gallery || []).includes(key)}">Gallery</button>
          <button type="button" data-remove="${esc(key)}">Take off</button>
        </div>
      </div>
    </figure>`;
  };

  /* ---------- editing ---------- */
  /* ONE LISTING'S HANDLERS AT A TIME. The pane is one element that lives as long as the page;
     only its contents are replaced. Its handlers used to pile up, one set per listing opened, each
     holding that listing's own draft, so a photograph made "Main" or a pasted write-up went into
     every listing opened since the page loaded, and one press of Save saved them all
     (2026-12-27: Gemini Hub's cover, text and prices on Peponi and Altura). Anything listening
     on the pane from inside wire() must take `signal`. */
  let wired = new AbortController();
  const unwire = () => { wired.abort(); wired = new AbortController(); return wired.signal; };

  function wire(l) {
    const pane = $('[data-pane]');
    const signal = unwire();
    /* The write-up, amenities and unit types go back ONLY once they have been touched. The
       form used to send `intro` on every Save, holding just the summary line — so saving a
       new main photo quietly deleted every paragraph under it. */
    const draft = JSON.parse(JSON.stringify({
      slug: l.slug, status: l.status, featured: l.featured,
      price: l.price || {}, images: l.images || {}, alt: l.alt || {},
    }));
    const readUnits = () => [...pane.querySelectorAll('[data-unit-row]')].map((r) => ({
      name: r.querySelector('[data-u="name"]').value,
      size: r.querySelector('[data-u="size"]').value,
      price: r.querySelector('[data-u="price"]').value,
    }));

    pane.addEventListener('input', (e) => {
      const f = e.target.dataset.f;
      if (f) {
        const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
        if (f.startsWith('price.')) draft.price[f.slice(6)] = v; else draft[f] = v;
      }
      if (e.target.dataset.alt) draft.alt[e.target.dataset.alt] = e.target.value;
      if (e.target.dataset.u) draft.units = readUnits();
    }, { signal });

    pane.addEventListener('click', async (e) => {
      const b = e.target.closest('button, a'); if (!b) return;

      if (b.hasAttribute('data-check-live')) {
        b.disabled = true;
        try {
          const now = (await api('/listings')).listings.find((x) => x.slug === l.slug);
          if (now && now.url) { b.outerHTML = viewLink(now); toast('It is on the website now. Press View on the site.'); }
          else toast('Not on the website yet. Press Publish, wait a minute, then press this again.', 'bad');
        } catch (err) { toast(err.message, 'bad'); } finally { b.disabled = false; }
        return;
      }
      if (b.hasAttribute('data-unit-add')) {
        pane.querySelector('[data-units]').insertAdjacentHTML('beforeend', unitRowHtml({}, l.purpose));
        pane.querySelector('[data-units] [data-unit-row]:last-child [data-u="name"]').focus();
      }
      if (b.hasAttribute('data-unit-del')) {
        b.closest('[data-unit-row]').remove();
        draft.units = readUnits();
      }

      if (b.dataset.roleSet === 'cover') {
        draft.images.cover = b.dataset.key;
        pane.querySelectorAll('[data-role-set="cover"]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.key === b.dataset.key)));
      }
      if (b.dataset.roleSet === 'gallery') {
        const g = draft.images.gallery = draft.images.gallery || [];
        const at = g.indexOf(b.dataset.key);
        if (at >= 0) g.splice(at, 1); else g.push(b.dataset.key);
        b.setAttribute('aria-pressed', String(at < 0));
      }
      if (b.dataset.remove) {
        const key = b.dataset.remove;
        if (draft.images.cover === key) return toast('That is the main photo — make another one the main photo first.', 'bad');
        draft.images.gallery = (draft.images.gallery || []).filter((k) => k !== key);
        for (const r of ['portrait', 'hero']) if (draft.images[r] === key) delete draft.images[r];
        b.closest('.shot').remove();
        toast('Taken off this listing. Press Save, then Publish.');
      }

      if (b.dataset.save !== undefined || b.hasAttribute('data-save')) {
        try { await api('/listing', draft); markDirty(l.slug); toast('Saved. Press Publish to put it on the website.'); await load(); }
        catch (ex) { toast(ex.message, 'bad'); }
      }
      if (b.hasAttribute('data-revert')) {
        if (!confirm('Undo every change made here and go back to what the website had?')) return;
        try { await api('/listing/revert', { slug: l.slug }); markDirty(l.slug); toast('Reverted.'); await load(); }
        catch (ex) { toast(ex.message, 'bad'); }
      }
      if (b.hasAttribute('data-delete')) {
        if (!confirm(`Delete "${l.name}" completely? This one was created here, so it is gone for good — not just hidden.`)) return;
        try { await api('/listing/delete', { slug: l.slug }); markDirty(l.slug); current = null; toast('Deleted.'); await load(); $('[data-pane]').innerHTML = '<p class="empty">Choose a property from the list.</p>'; }
        catch (ex) { toast(ex.message, 'bad'); }
      }
      if (b.hasAttribute('data-hide')) {
        if (!confirm(`Take "${l.name}" off the website? Its page and all its cards disappear. You can put it back from the list.`)) return;
        try { await api('/listing/visibility', { slug: l.slug, hidden: true }); markDirty(l.slug); current = null; toast('Hidden. Press Publish to update the website.'); await load(); }
        catch (ex) { toast(ex.message, 'bad'); }
      }
    }, { signal });

    /* ---------- uploads: a batch at a time, one after another ----------
       ONE AT A TIME IS DELIBERATE, not laziness. Each upload is resized into eight files
       and both runtimes write a manifest; firing a batch off in parallel is exactly what
       loses entries, which is how a listing came to name photographs that no longer existed and
       the site stopped building. Sequential also means the progress line is the truth.
       The listing is saved ONCE, at the end, and only names photographs the server confirmed —
       a failed upload leaves nothing behind pointing at a file that was never written. */
    const drop = $('[data-drop]', pane);
    const progress = $('[data-progress]', pane);
    let busy = false;

    /* Everything a photograph needs is made HERE, before it is sent (2026-12-27).
       1. A smaller original (2026-12-25: "using the phone makes the whole process very slow").
          A phone photograph is 4000px and 3-6MB, while the largest size the site makes is
          1600px wide. 2400px on the long edge leaves room to re-cut it later.
       2. Every size the website uses, cut to the shapes the server names in its options.
          Cloudflare did this, and allows about 1,000 photographs a month for free.
       If this browser cannot open the photograph, or anything below fails, the photograph goes
       up on its own and the server resizes it as it always did. */
    const MAX_EDGE = 2400;
    const canvas = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; return c; };
    const free = (c) => { c.width = c.height = 0; };   // iPhones cap total canvas memory; do not wait for the collector
    const toBlob = (c, type, q) => new Promise((r) => c.toBlob(r, type, q));

    const decode = async (file) => {
      try { return await createImageBitmap(file, { imageOrientation: 'from-image' }); } catch { /* older Safari */ }
      const im = new Image();
      const url = URL.createObjectURL(file);
      try { im.src = url; await im.decode(); } finally { setTimeout(() => URL.revokeObjectURL(url), 60000); }
      return im;
    };

    /* Draw one rectangle of `src` at w×h, halving on the way down: a single big reduction skips
       pixels in some browsers and leaves railings and tiles jagged. */
    const cut = (src, sx, sy, sw, sh, w, h, ground) => {
      let from = src, box = [sx, sy, sw, sh];
      for (;;) {
        const last = box[2] <= w * 2;
        const c = last ? canvas(w, h) : canvas(Math.round(box[2] / 2), Math.round(box[3] / 2));
        const g = c.getContext('2d');
        g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high';
        if (ground) { g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }   // JPEG has no transparency
        g.drawImage(from, ...box, 0, 0, c.width, c.height);
        if (from !== src) free(from);
        if (last) return c;
        from = c; box = [0, 0, c.width, c.height];
      }
    };

    /* Safari's canvas, and so every browser on an iPhone, quietly writes a PNG when asked for
       WebP. Those load a small converter instead (public/vendor/webp). */
    const webp = async (c) => {
      const blob = await toBlob(c, 'image/webp', 0.78);
      if (blob && blob.type === 'image/webp') return blob;
      webp.lib ||= import('/vendor/webp/webp_enc.js').then((m) => m.default({ noInitialRun: true }));
      const lib = await webp.lib;
      const px = c.getContext('2d').getImageData(0, 0, c.width, c.height);
      const out = lib.encode(px.data, c.width, c.height, WEBP_OPTIONS);
      if (!out) throw new Error('could not write WebP');
      return new Blob([out], { type: 'image/webp' });
    };

    const crops = async (src, W, H) => {
      const shapes = (data.options || {}).shapes;
      if (!shapes) return [];
      const out = [];
      // the centre of the photograph, at the shape's own proportions
      const centred = (ratio, w, h, ground) => {
        const cw = Math.min(W, H * ratio), ch = cw / ratio;
        return cut(src, (W - cw) / 2, (H - ch) / 2, cw, ch, w, h, ground);
      };
      for (const [shape, { ratio, widths }] of Object.entries(shapes)) {
        const max = Math.round(Math.min(W, H * ratio));
        const ws = widths.filter((w) => w <= max);   // never upscaled; the same rule as cropPlan() in core.mjs
        if (!ws.length) ws.push(max);
        for (const w of ws) {
          const c = centred(ratio, w, Math.round(w / ratio));
          out.push([`crop:${shape}-${w}`, await webp(c), `${shape}-${w}.webp`]);
          free(c);
        }
      }
      const og = centred(1200 / 630, 1200, 630, true);   // the picture WhatsApp and Facebook show
      const share = await toBlob(og, 'image/jpeg', 0.8);
      if (!share) throw new Error('could not write the share picture');
      out.push(['crop:og', share, 'og.jpg']);
      free(og);
      return out;
    };

    /** The photograph to send, and its resized copies (none if this browser cannot make them). */
    const prepare = async (file) => {
      let src;
      try { src = await decode(file); } catch { return { file }; }
      const W = src.naturalWidth || src.width, H = src.naturalHeight || src.height;
      let send = file, made = [];
      try {
        const scale = Math.min(1, MAX_EDGE / Math.max(W, H));
        if (file.size > 900 * 1024 && (scale < 1 || file.size > 2.5 * 1024 * 1024)) {
          const c = cut(src, 0, 0, W, H, Math.round(W * scale), Math.round(H * scale), true);
          const blob = await toBlob(c, 'image/jpeg', 0.9);
          free(c);
          if (blob && blob.size < file.size) send = new File([blob], file.name.replace(/\.[^.]+$/, '') + '.jpg', { type: 'image/jpeg' });
        }
        made = await crops(src, W, H);
      } catch (err) { made = []; console.warn('resizing here failed, leaving it to the server:', err); }
      if (src.close) src.close();
      return { file: send, crops: made, w: W, h: H };
    };

    const uploadOne = async (file) => {
      const p = await prepare(file);
      const fd = new FormData();
      fd.append('key', (l.slug + '-' + file.name.replace(/\.[^.]+$/, '')).toLowerCase());
      fd.append('file', p.file);
      if (p.crops && p.crops.length) {
        fd.append('w', p.w); fd.append('h', p.h);
        for (const c of p.crops) fd.append(...c);
      }
      const res = await fetch('/api/photo', { method: 'POST', body: fd });
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(out.error || 'that upload did not work');
      return out;
    };

    const upload = async (fileList) => {
      // sort by name, so a batch lands in the order the files are numbered rather than
      // whatever order the picker happened to hand them over in
      const files = [...(fileList || [])].filter((f) => f && /^image\//.test(f.type))
        .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
      if (!files.length) return;
      if (busy) return toast('Still working through the last batch — one moment.', 'bad');
      busy = true;
      progress.hidden = false;

      const added = [];
      const failed = [];
      for (const [i, file] of files.entries()) {
        progress.textContent = files.length > 1
          ? `Resizing ${i + 1} of ${files.length} — ${file.name}`
          : `Resizing ${file.name}…`;
        try {
          const out = await uploadOne(file);
          added.push(out);
          // the first photograph on a listing with none becomes its main one; the rest join
          // the gallery. Held in memory until the whole batch is done, then saved once.
          draft.images.gallery = draft.images.gallery || [];
          if (!draft.images.cover) draft.images.cover = out.key;
          else draft.images.gallery.push(out.key + '-g');
        } catch (err) {
          failed.push(`${file.name} (${err.message})`);
        }
      }

      progress.hidden = true;
      progress.textContent = '';
      busy = false;

      if (added.length) {
        await api('/listing', draft);
        markDirty(l.slug);
      }
      if (failed.length) {
        toast(`${added.length} added. These did not go up: ${failed.join('; ')}`, 'bad');
      } else if (added.length > 1) {
        toast(`${added.length} photographs added, each resized into ${added[0].written.length} sizes.`);
      } else if (added.length) {
        toast(`Added — resized from ${added[0].w}×${added[0].h} into ${added[0].written.length} sizes.`);
      }
      if (added.length) await load();
    };

    $('[data-file]', pane).addEventListener('change', (e) => { upload(e.target.files); e.target.value = ''; });
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
    drop.addEventListener('drop', (e) => upload(e.dataTransfer.files));
  }

  /* ---------- add a property ---------- */

  function renderNew() {
    unwire();
    current = null;
    renderList();
    const o = data.options || { locations: [], types: [] };
    $('[data-pane]').innerHTML = `${BACK}
      <div class="head">
        <div>
          <h2>Add a property</h2>
          <p>Fill in what you know. Everything here can be changed afterwards.</p>
        </div>
      </div>

      <section class="card">
        <h3>The basics</h3>
        <p class="hint">The name and the price are the only two we cannot work out for you.</p>
        <div class="grid two">
          <label class="field"><span>Name</span>
            <input data-n="name" placeholder="Ivy Myst Residence" required />
            <small>As it should read on the card.</small>
          </label>
          <label class="field"><span>Where it is</span>
            <select data-n="location">${o.locations.map((k) => `<option value="${k}"${k === 'westlands' ? ' selected' : ''}>${esc(LOC_LABEL(k))}</option>`).join('')}</select>
          </label>
        </div>
        <div class="grid three" style="margin-top:14px">
          <label class="field"><span>What it is</span>
            <select data-n="type">${o.types.map(([k, t]) => `<option value="${k}">${esc(t)}</option>`).join('')}</select>
          </label>
          <label class="field"><span>For sale or to let</span>
            <select data-n="purpose" data-purpose-select><option value="sale">For sale</option><option value="rent">To let</option></select>
          </label>
          <label class="field" data-term-field hidden><span>Letting term</span>
            <select data-n="term"><option value="long">Long term</option><option value="short">Short term (BnB)</option></select>
            <small>Short-term lets filter separately on the website.</small>
          </label>
          <label class="field" data-stage-field><span>Ready or off plan</span>
            <select data-n="stage"><option value="">Not set</option><option value="ready">Ready</option><option value="offplan">Off plan</option></select>
            <small>Sorts it under the website menu&rsquo;s Ready or Off plan.</small>
          </label>
          <label class="field" data-furnish-field hidden><span>Furnishing</span>
            <select data-n="furnished"><option value="">Not set</option><option value="furnished">Furnished</option><option value="unfurnished">Unfurnished</option></select>
            <small>Sorts it under the website menu&rsquo;s Furnished or Unfurnished.</small>
          </label>
          <label class="field"><span>One home, or a whole development</span>
            <select data-n="kind"><option value="property">A single property</option><option value="development">A development</option></select>
          </label>
        </div>
        <label class="field" style="margin-top:14px"><span>Headline <em class="opt">optional</em></span>
          <input data-n="title" maxlength="110" placeholder="Syokimau studio, 1, 2, 3 and 4 bedroom apartments for sale" />
          <small>The big heading on the property&rsquo;s page and the first words of its Google result. Leave it blank and we write one from the bedrooms, type and area.</small>
        </label>
        <label class="field" style="margin-top:14px"><span>Also available <em class="opt">optional</em></span>
          <input data-n="alsoAvailable" maxlength="60" placeholder="1, 2, 3 &amp; 4 bedrooms" />
          <small>Shows on the card as &ldquo;Also available: &hellip;&rdquo;. Type only what comes after the colon.</small>
        </label>
        <label class="field" style="margin-top:14px"><span>Street address</span>
          <input data-n="address" placeholder="Mandera Road, Kileleshwa, Nairobi" />
          <small>Leave it blank and we will just say the area.</small>
        </label>
      </section>

      <section class="card">
        <h3>Price</h3>
        <div class="grid three">
          <label class="field"><span>Figure</span>
            <input data-n="priceNum" placeholder="12.5" inputmode="decimal" required />
            <small>Numbers only. The budget filter sorts on this.</small>
          </label>
          <label class="field"><span>Unit</span>
            <select data-n="priceUnit"><option value="M">Millions (M)</option><option value="K">Thousands (K)</option><option value="">None</option></select>
          </label>
          <label class="field"><span>Price shown</span>
            <input data-n="priceLabel" placeholder="From KES 12.5M" />
            <small>Leave blank and we write it for you.</small>
          </label>
        </div>
      </section>

      <section class="card">
        <h3>The home</h3>
        <div class="grid three">
          <label class="field"><span>Bedrooms</span><input data-n="beds" placeholder="2" inputmode="numeric" />
            <small>Leave blank if you do not know it.</small></label>
          <label class="field"><span>Bathrooms</span><input data-n="baths" placeholder="2" inputmode="numeric" />
            <small>Blank, not 0.</small></label>
          <label class="field"><span>Area in m²</span><input data-n="area" placeholder="120" inputmode="decimal" />
            <small>The page says "on request" for anything left blank.</small></label>
        </div>
        <div class="grid three" style="margin-top:14px">
          <label class="field"><span>Position <em class="opt">optional</em></span>
            <input data-n="position" inputmode="numeric" pattern="[0-9]*" maxlength="3" placeholder="Newest first" />
            <small>1 shows first on the website, then 2, 3&hellip; Blank goes by newest.</small>
          </label>
          <label class="field"><span>Status</span>
            <input data-n="status" placeholder="Off-plan" />
            <small>The badge on the photograph. Blank uses "For sale" or "To let".</small>
          </label>
          <div class="field"><span>On the homepage</span>
            <label class="check"><input type="checkbox" data-n="featured" /> Show among the featured properties</label>
          </div>
        </div>
        <label class="field" style="margin-top:14px"><span>Description</span>
          <textarea data-n="intro" rows="8" placeholder="Paste the full write-up. The first line is the summary; each line after it is a paragraph."></textarea>
        </label>
      </section>

      <div class="draft-note">
        <div><strong>Photographs come next.</strong> Once this is created you will land on its page
        and can add them. It stays off the website until it has at least one.</div>
      </div>

      <div class="head-actions" style="margin-top:22px">
        <button type="button" class="primary" data-create>Create it</button>
        <button type="button" class="ghost" data-cancel>Cancel</button>
      </div>`;

    const pane = $('[data-pane]');
    pane.querySelector('[data-cancel]').addEventListener('click', () => {
      $('[data-pane]').innerHTML = '<p class="empty">Choose a property from the list.</p>';
    });
    const purposeSel = pane.querySelector('[data-purpose-select]');
    const termField = pane.querySelector('[data-term-field]');
    if (purposeSel && termField) {
      const stageField = pane.querySelector('[data-stage-field]');
      const furnishField = pane.querySelector('[data-furnish-field]');
      const sync = () => {
        const rent = purposeSel.value === 'rent';
        termField.hidden = !rent; furnishField.hidden = !rent; stageField.hidden = rent;
      };
      purposeSel.addEventListener('change', sync);
      sync();
    }
    pane.querySelector('[data-create]').addEventListener('click', async (e) => {
      /* HOLD THE BUTTON IN A VARIABLE. `e.currentTarget` is only set while the event is being
         dispatched, and dispatch ends at the first await — so in the catch below it was null,
         the line meant to re-enable the button threw instead, and the button stayed dead until
         the page was reloaded. Every failed create did it: the client saw "Give the price as a
         number", fixed the price, and could never click Create again. */
      const btn = e.currentTarget;
      const form = {};
      pane.querySelectorAll('[data-n]').forEach((el) => { form[el.dataset.n] = el.type === 'checkbox' ? el.checked : el.value; });

      // say what is wrong here rather than after a round trip, and put the cursor in the box
      const missing = !String(form.name || '').trim() ? ['name', 'Give the listing a name first.']
        : !/\d/.test(String(form.priceNum || '')) ? ['priceNum', 'Give the price as a number, for example 18.2.']
        : null;
      if (missing) {
        const el = pane.querySelector(`[data-n="${missing[0]}"]`);
        if (el) { el.focus(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        return toast(missing[1], 'bad');
      }

      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Creating…';
      try {
        const r = await api('/listing/create', form);
        markDirty(r.slug);
        toast('Created. Add a photograph and it goes on the website.');
        await load();
        renderOne(r.slug);
        revealPane();
      } catch (ex) {
        toast(ex.message, 'bad');
      } finally {
        // on success the pane has been replaced and this button is detached, which is harmless
        btn.disabled = false;
        btn.textContent = label;
      }
    });
  }

  $('[data-new]').addEventListener('click', () => { renderNew(); revealPane(); });
  $('[data-stats]').addEventListener('click', () => { renderStats(30); revealPane(); });

  /* ---------- website visitors (stats.mjs on the Worker) ---------- */
  const RANGE_LABEL = { 7: '7 days', 30: '30 days', 90: '90 days', 365: 'A year' };
  const fmtDay = (d, opts) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { timeZone: 'UTC', ...opts });
  const pageName = (p) => {
    if (p === '/') return 'Home page';
    const m = /^\/listing-(.+)$/.exec(p);
    const l = m && data.listings.find((x) => x.slug === m[1]);
    if (l) return l.name;
    const t = p.replace(/^\//, '').replace(/-/g, ' ');
    return t.charAt(0).toUpperCase() + t.slice(1);
  };
  /* A bar a day up to a month; past that the bars would be hairlines, so a week or a month each. */
  function buckets(series, days) {
    if (days <= 30) return series.map((d) => ({ label: fmtDay(d.day, { day: 'numeric', month: 'short' }), ...d }));
    const key = days <= 90 ? (d, i) => Math.floor((series.length - 1 - i) / 7) : (d) => d.day.slice(0, 7);
    const out = new Map();
    series.forEach((d, i) => {
      const k = key(d, i);
      const b = out.get(k) || { label: '', visitors: 0, views: 0, first: d.day };
      b.visitors += d.visitors; b.views += d.views; b.last = d.day;
      out.set(k, b);
    });
    return [...out.values()].map((b) => ({ ...b, label: days <= 90
      ? `Week of ${fmtDay(b.first, { day: 'numeric', month: 'short' })}`
      : fmtDay(b.first, { month: 'short', year: 'numeric' }) }));
  }

  async function renderStats(days) {
    unwire();
    current = null; renderList();
    const pane = $('[data-pane]');
    pane.innerHTML = `${BACK}<div class="head"><div><h2>Website visitors</h2><p>Loading…</p></div></div>`;
    let s;
    try { s = await api(`/stats?days=${days}`, undefined); }
    catch (ex) { pane.querySelector('.head p').textContent = ex.message; return; }
    if (s.unavailable) {
      pane.querySelector('.head p').textContent = 'Visitor numbers are counted on the live dashboard only.';
      return;
    }
    const today = s.series[s.series.length - 1] || { visitors: 0, views: 0 };
    const bars = buckets(s.series, s.days);
    const max = Math.max(1, ...bars.map((b) => b.visitors));
    const word = (n, one, many) => `${n.toLocaleString('en-GB')} ${n === 1 ? one : many}`;
    pane.innerHTML = `${BACK}
      <div class="head">
        <div>
          <h2>Website visitors</h2>
          <p>${s.since ? `Counting since ${fmtDay(s.since, { day: 'numeric', month: 'long', year: 'numeric' })}.` : 'Counting starts with the next visit.'} People only &mdash; search engines are left out.</p>
        </div>
      </div>

      <section class="card">
        <div class="stat-row">
          <div class="stat"><span>Today</span><b>${today.visitors.toLocaleString('en-GB')}</b><small>${word(today.visitors, 'visitor', 'visitors')}, ${word(today.views, 'page viewed', 'pages viewed')}</small></div>
          <div class="stat"><span>Last ${RANGE_LABEL[s.days].toLowerCase().replace('a year', 'year')}</span><b>${s.totals.visitors.toLocaleString('en-GB')}</b><small>${word(s.totals.views, 'page viewed', 'pages viewed')}</small></div>
          <div class="stat"><span>A day, on average</span><b>${Math.round(s.totals.visitors / s.days).toLocaleString('en-GB')}</b><small>over the ${RANGE_LABEL[s.days].toLowerCase().replace('a year', 'year')}</small></div>
        </div>
      </section>

      <section class="card">
        <div class="range" role="group" aria-label="Period">
          ${Object.entries(RANGE_LABEL).map(([d, t]) => `<button type="button" data-range="${d}" aria-pressed="${Number(d) === s.days}">${t}</button>`).join('')}
        </div>
        <div class="chart"${bars.length > 14 ? " data-dense" : ""} role="img" aria-label="Visitors ${s.days <= 30 ? 'a day' : s.days <= 90 ? 'a week' : 'a month'} over the last ${RANGE_LABEL[s.days].toLowerCase()}">
          ${bars.map((b) => `<div class="chart-col" title="${esc(b.label)}: ${word(b.visitors, 'visitor', 'visitors')}, ${word(b.views, 'page viewed', 'pages viewed')}">
            <span class="chart-n">${b.visitors || ''}</span>
            <span class="chart-bar" style="height:${Math.round((b.visitors / max) * 100)}%"></span>
          </div>`).join('')}
        </div>
        <div class="chart-axis"><span>${esc(bars[0] ? bars[0].label : '')}</span><span>${esc(bars.length ? bars[bars.length - 1].label : '')}</span></div>
        <p class="hint" style="margin:14px 0 0">A visitor is one person on one day, so someone who comes back tomorrow counts again.</p>
      </section>

      <section class="card">
        <h3>Most viewed pages</h3>
        ${s.pages.length ? `<ol class="top-pages">${s.pages.map((p) => `<li><span>${esc(pageName(p.path))}</span><b>${word(p.views, 'view', 'views')}</b></li>`).join('')}</ol>`
          : '<p class="hint">Nothing yet over this period.</p>'}
      </section>`;
  }
  $('[data-pane]').addEventListener('click', (e) => {
    const r = e.target.closest('[data-range]');
    if (r) renderStats(Number(r.dataset.range));
  });
  $('[data-pane]').addEventListener('click', (e) => {
    if (!e.target.closest('[data-back]')) return;
    const on = current && $(`[data-list] [data-open="${CSS.escape(current)}"]`);
    scrollClear(on || $('.side'));
  });

  /* ---------- list navigation ---------- */
  $('[data-list]').addEventListener('click', async (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.open) { const r = renderOne(b.dataset.open); revealPane(); return r; }
    if (b.dataset.show) {
      try { await api('/listing/visibility', { slug: b.dataset.show, hidden: false }); markDirty(b.dataset.show); toast('Back on the website once you Publish.'); await load(); }
      catch (ex) { toast(ex.message, 'bad'); }
    }
  });

  /* ---------- publish ---------- */
  $('[data-publish]').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    btn.disabled = true; btn.textContent = 'Publishing…';
    try {
      const r = await api('/publish', {});
      $('[data-log-body]').innerHTML = r.steps.map((s) =>
        `<p class="step" data-ok="${s.ok}">${s.ok ? '✓' : '✕'} ${esc(s.step)}</p><pre>${esc((s.out || '').trim() || 'nothing to report')}</pre>`).join('');
      $('[data-log]').showModal();
      if (r.ok) { clearDirty(); toast('The website is up to date.'); } else toast('Something failed — see the details.', 'bad');
    } catch (ex) { toast(ex.message, 'bad'); }
    btn.disabled = false; btn.textContent = 'Publish to the website';
  });
})();
