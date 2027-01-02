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
  let form = null;           // its edit form: what has been touched in it (wire(), below)
  let dirty = new Set();     // slugs changed since the last publish
  const batches = new Map(); // photographs going up: slug -> its batch (addPhotos(), below)
  let photosLanded = 0;      // goes up as each photograph is put on its listing

  /* ---------- plumbing ---------- */
  // must match FORM_VERSION in core.mjs; the server refuses anything sent from an older copy of this page
  const FORM_VERSION = '2';

  /* A sign-in lasts 12 hours. When it runs out, the sign-in screen comes up over whatever is open
     and the same request goes again afterwards. It used to be a four-second message and no way to
     sign in but a refresh, which threw away everything typed (2026-12-28). */
  let waiting = [];
  const signInAgain = () => new Promise((go) => { waiting.push(go); app.hidden = true; gate.hidden = false; });

  async function send(path, init) {
    for (;;) {
      const res = await fetch('/api' + path, init).catch(() => { throw new Error('No connection. Check the internet and try again.'); });
      if (res.status === 401 && path !== '/login') { await signInAgain(); continue; }
      const out = await res.json().catch(() => ({}));
      if (!res.ok) throw Object.assign(new Error(out.error || `Something went wrong (${res.status}).`), { status: res.status });
      return out;
    }
  }
  const api = (path, body, method = 'POST') => send(path, body === undefined
    ? { method: 'GET' }
    : { method, headers: { 'content-type': 'application/json', 'x-dash-form': FORM_VERSION }, body: JSON.stringify(body) });

  let toastTimer;
  const toast = (msg, tone = 'good') => {
    const t = $('[data-toast]');
    t.textContent = msg; t.dataset.tone = tone; t.hidden = false;
    clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, tone === 'bad' ? 9000 : 4200);
  };
  const esc = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

  const showPending = () => {
    const p = $('[data-pending]');
    p.hidden = !dirty.size || batches.size > 0;   // one label at a time: "Adding photos" while they go up
    p.textContent = `${dirty.size} change${dirty.size === 1 ? '' : 's'} not yet on the website`;
  };
  const markDirty = (slug) => { dirty.add(slug); showPending(); };

  /* ---------- sign in ---------- */
  $('[data-login]').addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('[data-login-error]');
    err.hidden = true;
    try { await api('/login', { password: new FormData(e.target).get('password') }); }
    catch (ex) { err.textContent = ex.message; err.hidden = false; return; }
    gate.hidden = true; app.hidden = false;
    waiting.splice(0).forEach((go) => go());
    try { await refresh(); } catch (ex) { toast(ex.message, 'bad'); }
  });

  $('[data-logout]').addEventListener('click', async () => {
    try { await api('/logout', {}); } catch (ex) { return toast(ex.message, 'bad'); }
    app.hidden = true; gate.hidden = false;
  });

  /* ---------- load ---------- */
  // `url` comes from the server: the website is on a different address from this dashboard
  const viewLink = (l) => `<a class="ghost" href="${esc(l.url)}" target="_blank" rel="noopener">View on the site</a>`;

  /* Read everything again and redraw the LIST, never the pane. The pane holds what is being typed,
     and this runs after things that finish in their own time: a photograph, a Save on another
     listing. It used to redraw whatever was open, which wiped a half-written property, or the
     write-up being pasted into another one, the moment an upload finished (2026-12-28). */
  let asked = 0, shown = 0;
  async function refresh() {
    const n = ++asked;
    let d, at;
    do { at = photosLanded; d = await api('/listings'); } while (at !== photosLanded);   // one landed meanwhile: this may not have it
    if (n < shown) return;   // a later answer is already in
    shown = n;
    data = d;
    renderList();
  }

  function clearPane() {
    unwire();
    current = null;
    $('[data-pane]').innerHTML = '<p class="empty">Choose a property from the list.</p>';
    renderList();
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
  const listingActions = (l) => `
          ${l.draft ? '' : l.url ? viewLink(l) : '<button type="button" class="ghost" data-check-live>Not on the site yet</button>'}
          ${l.edited && !l.mine ? '<button type="button" class="ghost" data-revert>Undo my changes</button>' : ''}
          ${l.draft ? '' : '<button type="button" class="danger" data-hide>Hide from the website</button>'}
          ${l.mine ? '<button type="button" class="danger" data-delete>Delete for good</button>' : ''}`;

  // every photograph on a listing, main one first
  const keysOf = (im) => (im ? [im.cover, im.portrait, im.hero, ...(im.gallery || [])].filter(Boolean) : []);
  const roleOf = (im, k) => (im.cover === k ? 'Main photo' : im.portrait === k ? 'Tall photo' : im.hero === k ? 'Page banner'
    : (im.gallery || []).includes(k) ? 'In the gallery' : 'Not on this property');

  function renderOne(slug) {
    const l = data.listings.find((x) => x.slug === slug);
    if (!l) return clearPane();
    current = slug;

    $('[data-pane]').innerHTML = `${BACK}
      <div class="head">
        <div>
          <h2>${esc(l.name)}</h2>
          <p>${esc(l.type)} · ${esc(l.address)} · reference ${esc(l.ref)}</p>
        </div>
        <div class="head-actions" data-listing-actions>${listingActions(l)}</div>
      </div>
      ${l.draft ? `<div class="draft-note"><div><strong>Not on the website yet.</strong>
        Add a photograph below, then press Publish. Until then nobody can see it.</div></div>` : ''}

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

${l.home ? `      <section class="card">
        <h3>${l.home.rooms ? 'Rooms, size and road' : 'Size and road'}</h3>
        <p class="hint">The figures on the property&rsquo;s card and at the top of its page. Anything left blank says &ldquo;on request&rdquo;.</p>
        <div class="grid ${l.home.rooms ? 'three' : 'two'}">
          ${l.home.rooms ? `<label class="field"><span>Bedrooms</span>
            <input data-f="beds" value="${esc(l.home.beds)}" maxlength="20" placeholder="3" />
            <small>A number, or 2-3. Leave a studio blank.</small>
          </label>
          <label class="field"><span>Bathrooms</span>
            <input data-f="baths" value="${esc(l.home.baths)}" maxlength="20" placeholder="2" />
            <small>A number, or 2-3.</small>
          </label>` : ''}
          <label class="field"><span>Size in m&sup2;</span>
            <input data-f="area" value="${esc(l.home.area)}" maxlength="40" placeholder="120" />
            <small>For square feet, type sqft after the number.</small>
          </label>
        </div>
        <label class="field" style="margin-top:14px"><span>Road or place</span>
          <input data-f="address" value="${esc(l.address)}" maxlength="90" placeholder="Riara Road" />
          <small>Shown with the pin on the card. Leave it blank to show the area.</small>
        </label>
      </section>

` : ''}      <section class="card">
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
          ${[...new Set(keysOf(l.images))].map((k) => shot(k, l)).join('') || '<p class="empty">No photographs on this listing yet.</p>'}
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

  // `l` is a listing, or the open form: anything with `images` and `alt`
  const shot = (key, l) => {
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
        <span class="shot-role">${esc(roleOf(l.images || {}, key))}</span>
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
  const touched = (f) => Object.keys(f.patch).length > 0;
  function unwire() {
    // typed on a listing whose photographs are still going up: saved with them, even if he moves on
    if (form && touched(form) && batches.has(form.slug)) {
      const f = form;
      save(f).then(refresh).catch((ex) => toast(`${f.name}: what you typed is not saved. ${ex.message}`, 'bad'));
    }
    form = null;
    wired.abort(); wired = new AbortController();
    return wired.signal;
  }

  /** Send what has been touched on a form, and nothing else. */
  async function save(f) {
    const sent = f.patch;
    f.patch = {};
    try { await api('/listing', { slug: f.slug, ...sent, ...(sent.images ? { seen: [...f.seen] } : {}) }); }
    catch (ex) {
      // it goes again with the next Save, under anything typed since
      f.patch = { ...sent, ...f.patch, ...(sent.alt ? { alt: { ...sent.alt, ...f.patch.alt } } : {}) };
      throw ex;
    }
    markDirty(f.slug);
  }

  function wire(l) {
    const pane = $('[data-pane]');
    const signal = unwire();
    /* ONLY WHAT IS TOUCHED GOES INTO `patch`, and only `patch` is sent. The form used to send its
       other boxes too, as they were when it was opened: saving a new main photo deleted every
       paragraph under the summary line. */
    const f = form = {
      slug: l.slug, name: l.name, patch: {},
      price: { ...l.price }, alt: { ...l.alt },
      images: JSON.parse(JSON.stringify(l.images || {})),
      seen: new Set(keysOf(l.images)),   // every photograph it has shown; see keepUnseen() in core.mjs
    };
    const readUnits = () => [...pane.querySelectorAll('[data-unit-row]')].map((r) => ({
      name: r.querySelector('[data-u="name"]').value,
      size: r.querySelector('[data-u="size"]').value,
      price: r.querySelector('[data-u="price"]').value,
    }));
    const photosMoved = () => {
      f.patch.images = f.images;
      pane.querySelectorAll('[data-shot]').forEach((t) => {
        const k = t.dataset.shot;
        $('.shot-role', t).textContent = roleOf(f.images, k);
        $('[data-role-set="cover"]', t).setAttribute('aria-pressed', String(f.images.cover === k));
        $('[data-role-set="gallery"]', t).setAttribute('aria-pressed', String((f.images.gallery || []).includes(k)));
      });
    };

    /* The server has just put a photograph on this listing (attachPhoto in core.mjs, the same
       rule as here). Add its tile and touch nothing else: he may be typing. */
    f.land = (key, now) => {
      const k = f.images.cover ? `${key}-g` : key;
      if (f.images.cover) (f.images.gallery ||= []).push(k); else f.images.cover = k;
      f.seen.add(key).add(`${key}-g`);
      const none = $('.shots .empty', pane);
      if (none) none.remove();
      $('.shots', pane).insertAdjacentHTML('beforeend', shot(k, f));
      const note = $('.draft-note', pane);
      if (note && now) { note.remove(); $('[data-listing-actions]', pane).innerHTML = listingActions(now); }
    };

    pane.addEventListener('input', (e) => {
      const d = e.target.dataset;
      if (d.f) {
        const v = e.target.type === 'checkbox' ? e.target.checked : e.target.value;
        if (d.f.startsWith('price.')) { f.price[d.f.slice(6)] = v; f.patch.price = f.price; } else f.patch[d.f] = v;
      }
      if (d.alt) { f.alt[d.alt] = e.target.value; (f.patch.alt ||= {})[d.alt] = e.target.value; }
      if (d.u) f.patch.units = readUnits();
    }, { signal });

    pane.addEventListener('click', async (e) => {
      const b = e.target.closest('button, a'); if (!b) return;
      const failed = (ex) => toast((form === f ? '' : `${l.name}: `) + ex.message, 'bad');

      if (b.hasAttribute('data-check-live')) {
        b.disabled = true;
        try {
          const now = (await api('/listings')).listings.find((x) => x.slug === l.slug);
          if (now && now.url) { b.outerHTML = viewLink(now); toast('It is on the website now. Press View on the site.'); }
          else toast('Not on the website yet. Press Publish, wait a minute, then press this again.', 'bad');
        } catch (ex) { failed(ex); } finally { b.disabled = false; }
        return;
      }
      if (b.hasAttribute('data-unit-add')) {
        pane.querySelector('[data-units]').insertAdjacentHTML('beforeend', unitRowHtml({}, l.purpose));
        pane.querySelector('[data-units] [data-unit-row]:last-child [data-u="name"]').focus();
      }
      if (b.hasAttribute('data-unit-del')) {
        b.closest('[data-unit-row]').remove();
        f.patch.units = readUnits();
      }

      if (b.dataset.roleSet === 'cover' && f.images.cover !== b.dataset.key) {
        /* THE OLD MAIN PHOTOGRAPH STAYS, in the gallery. It used to be left in neither place, so
           choosing another one took it off the listing without a word: eleven listings had lost
           the first photograph uploaded to them (2026-12-28). */
        const g = f.images.gallery ||= [], was = f.images.cover;
        const photo = (k) => k.replace(/-[gp]$/, '');
        if (was && !g.some((k) => photo(k) === photo(was))) g.unshift(was);
        f.images.cover = b.dataset.key;
        photosMoved();
      }
      if (b.dataset.roleSet === 'gallery') {
        const g = f.images.gallery ||= [];
        const at = g.indexOf(b.dataset.key);
        if (at >= 0) g.splice(at, 1); else g.push(b.dataset.key);
        photosMoved();
      }
      if (b.dataset.remove) {
        const key = b.dataset.remove;
        if (f.images.cover === key) return toast('That is the main photo — make another one the main photo first.', 'bad');
        f.images.gallery = (f.images.gallery || []).filter((k) => k !== key);
        for (const r of ['portrait', 'hero']) if (f.images[r] === key) delete f.images[r];
        b.closest('.shot').remove();
        photosMoved();
        toast('Taken off this listing. Press Save, then Publish.');
      }

      if (b.hasAttribute('data-save')) {
        if (!touched(f)) return toast(dirty.has(l.slug) ? 'Already saved. Press Publish to put it on the website.' : 'There is nothing new to save here.');
        b.disabled = true;
        try { await save(f); } catch (ex) { return failed(ex); } finally { b.disabled = false; }
        toast('Saved. Press Publish to put it on the website.');
        // show it as it was stored, unless he has typed more or opened something else since. It IS
        // saved, so a list that cannot be read again just now is not worth an error.
        try { await refresh(); if (form === f && !touched(f)) renderOne(l.slug); } catch { /* the next refresh has it */ }
      }
      if (b.hasAttribute('data-revert')) {
        if (!confirm('Undo every change made here and go back to what the website had?')) return;
        try {
          await api('/listing/revert', { slug: l.slug });
          f.patch = {}; markDirty(l.slug); toast('Reverted.');
          await refresh();
          if (form === f) renderOne(l.slug);
        } catch (ex) { failed(ex); }
      }
      if (b.hasAttribute('data-delete')) {
        if (!confirm(`Delete "${l.name}" completely? This one was created here, so it is gone for good — not just hidden.`)) return;
        try {
          await api('/listing/delete', { slug: l.slug });
          batches.delete(l.slug);   // photographs still waiting have nowhere to go
          markDirty(l.slug); toast('Deleted.');
          if (form === f) clearPane();
          await refresh();
        } catch (ex) { failed(ex); }
      }
      if (b.hasAttribute('data-hide')) {
        if (!confirm(`Take "${l.name}" off the website? Its page and all its cards disappear. You can put it back from the list.`)) return;
        try {
          await api('/listing/visibility', { slug: l.slug, hidden: true });
          markDirty(l.slug); toast('Hidden. Press Publish to update the website.');
          if (form === f) clearPane();
          await refresh();
        } catch (ex) { failed(ex); }
      }
    }, { signal });

    const drop = $('[data-drop]', pane);
    $('[data-file]', pane).addEventListener('change', (e) => { addPhotos(l, e.target.files); e.target.value = ''; });
    ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('is-over'); }));
    ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('is-over'); }));
    drop.addEventListener('drop', (e) => addPhotos(l, e.dataTransfer.files));
    showProgress();
  }

  /* ---------- photographs going up ----------
     ONE QUEUE FOR THE WHOLE PAGE, ONE PHOTOGRAPH AT A TIME. This used to live inside the open form,
     so pressing Save or opening anything else lost sight of it: the progress line went, a second
     batch wrote over the first, and it finished by redrawing whatever was open. Now it runs on its
     own, the server puts each photograph on its listing as it lands, and the form is only told
     (2026-12-28). One at a time, because a phone runs out of memory cutting several at once, and
     it keeps the progress line true. */
  let sending = false;
  const troubles = new Map();   // slug -> what did not go up, shown on the listing until more are added

  function addPhotos(l, fileList) {
    const all = [...(fileList || [])];
    if (!all.length) return;
    // sort by name, so a batch lands in the order the files are numbered rather than
    // whatever order the picker happened to hand them over in
    const files = all.filter((x) => /^image\//.test(x.type))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const b = batches.get(l.slug) || { slug: l.slug, name: l.name, files: [], total: 0, added: 0, failed: [] };
    b.files.push(...files);
    b.total += files.length;
    all.forEach((x) => { if (!files.includes(x)) b.failed.push(`${x.name} (not a JPEG or PNG)`); });
    batches.set(l.slug, b);
    troubles.delete(l.slug);
    if (sending) showProgress(); else sendPhotos();
  }

  async function sendPhotos() {
    sending = true;
    while (batches.size) {
      const [b] = batches.values();
      const file = b.files.shift();
      if (!file) { batches.delete(b.slug); await batchDone(b); continue; }
      b.now = file.name;
      showProgress();
      try { photoLanded(b, await uploadOne(b.slug, file)); }
      catch (ex) {
        b.failed.push(`${file.name} (${ex.message})`);
        // this page is out of date, or the listing is gone: the rest would be refused the same way
        if (ex.status === 409 || ex.status === 404) { b.stopped = ex.message; b.files = []; }
      }
    }
    sending = false;
    showProgress();
  }

  function photoLanded(b, out) {
    b.added++;
    photosLanded++;
    data.photos.push(...out.photos);
    markDirty(b.slug);
    const l = data.listings.find((x) => x.slug === b.slug);
    if (l) {
      const first = l.draft;
      Object.assign(l, { images: out.images, draft: false, edited: l.edited || !l.mine });
      if (first) renderList();
    }
    if (form && form.slug === b.slug) form.land(out.key, l);
  }

  async function batchDone(b) {
    let unsaved = '';
    // what he typed on the listing while they went up is saved with them
    if (form && form.slug === b.slug && touched(form) && b.added) {
      try { await save(form); await refresh(); } catch (ex) { unsaved = ` What you typed is not saved: ${ex.message}`; }
    }
    const added = b.added ? `${b.added} photograph${b.added === 1 ? '' : 's'} added to ${b.name}.` : '';
    const trouble = b.stopped || (b.failed.length ? `These did not go up: ${b.failed.join('; ')}.` : '');
    if (trouble) troubles.set(b.slug, trouble);
    if (trouble || unsaved) toast(`${added} ${trouble}${unsaved}`.trim(), 'bad');
    else toast(`${added} Press Publish to put ${b.added === 1 ? 'it' : 'them'} on the website.`);
  }

  function showProgress() {
    const [first] = batches.values();
    const at = (b) => `${b.total - b.files.length} of ${b.total}`;
    const bar = $('[data-sending]');
    bar.hidden = !first;
    if (first) bar.textContent = first.now ? `Adding photos: ${at(first)}` : 'Adding photos';
    showPending();
    const line = $('[data-progress]');
    if (!line || !form) return;
    const b = batches.get(form.slug);
    line.textContent = !b ? troubles.get(form.slug) || ''
      : b !== first ? `${b.files.length} waiting for the photographs on ${first.name} to finish`
      : b.now ? `Adding ${at(b)} — ${b.now}` : 'Adding…';
    line.hidden = !line.textContent;
  }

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

  async function uploadOne(slug, file) {
    const p = await prepare(file);
    const fd = new FormData();
    fd.append('key', (slug + '-' + file.name.replace(/\.[^.]+$/, '')).toLowerCase());
    fd.append('file', p.file);
    if (p.crops && p.crops.length) {
      fd.append('w', p.w); fd.append('h', p.h);
      for (const c of p.crops) fd.append(...c);
    }
    return send(`/photo?listing=${encodeURIComponent(slug)}`, { method: 'POST', headers: { 'x-dash-form': FORM_VERSION }, body: fd });
  }

  // closing the tab now would lose what is typed, or the photographs that have not gone up yet
  window.addEventListener('beforeunload', (e) => { if (batches.size || unsaved()) { e.preventDefault(); e.returnValue = true; } });
  // a photograph dropped beside the box would otherwise open in place of this page, and lose what is typed
  ['dragover', 'drop'].forEach((ev) => window.addEventListener(ev, (e) => {
    if (e.dataTransfer && [...e.dataTransfer.types].includes('Files')) e.preventDefault();
  }));

  /* ---------- add a property ---------- */

  function renderNew() {
    const signal = unwire();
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
    pane.querySelector('[data-cancel]').addEventListener('click', clearPane);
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
      const answers = {};
      pane.querySelectorAll('[data-n]').forEach((el) => { answers[el.dataset.n] = el.type === 'checkbox' ? el.checked : el.value; });

      // say what is wrong here rather than after a round trip, and put the cursor in the box
      const missing = !String(answers.name || '').trim() ? ['name', 'Give the listing a name first.']
        : !/\d/.test(String(answers.priceNum || '')) ? ['priceNum', 'Give the price as a number, for example 18.2.']
        : null;
      if (missing) {
        const el = pane.querySelector(`[data-n="${missing[0]}"]`);
        if (el) { el.focus(); el.scrollIntoView({ block: 'center', behavior: 'smooth' }); }
        return toast(missing[1], 'bad');
      }

      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = 'Creating…';
      let made;
      try { made = await api('/listing/create', answers); }
      catch (ex) {
        btn.disabled = false;
        btn.textContent = label;
        // with no answer at all, it may have been created and only the reply was lost
        return toast(ex.status ? ex.message : 'No connection. Refresh this page and look in the list before trying again: it may have been created.', 'bad');
      }
      /* IT EXISTS FROM HERE ON, so the button stays off. When the connection dropped while the
         list was being read again, this used to say "try again", and that made a second copy. */
      btn.textContent = 'Created';
      markDirty(made.slug);
      toast('Created. Add a photograph and it goes on the website.');
      try { await refresh(); }
      catch { return toast(`${answers.name.trim()} is created. Refresh this page to open it and add its photographs.`, 'bad'); }
      if (!signal.aborted) { renderOne(made.slug); revealPane(); }   // unless he has opened something else
    });
  }

  /* What is typed and not saved, by name, or nothing. It used to go without a word when he tapped
     another property (2026-12-28). A listing whose photographs are going up saves itself as he
     leaves, so there is nothing to ask. */
  const unsaved = () => (form ? touched(form) && !batches.has(form.slug) && form.name
    : [...document.querySelectorAll('[data-pane] [data-n]')].some((x) => /^(text|textarea)$/.test(x.type) && x.value !== x.defaultValue) && 'the new property');
  const mayLeave = () => !unsaved() || confirm(`What you typed on ${unsaved()} is not saved. Press Cancel to go back and save it, or OK to leave it.`);

  // already open: go back to it as he left it
  $('[data-new]').addEventListener('click', () => { if (!$('[data-create]')) { if (!mayLeave()) return; renderNew(); } revealPane(); });
  $('[data-stats]').addEventListener('click', () => { if (mayLeave()) { renderStats(30); revealPane(); } });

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
    const signal = unwire();
    current = null; renderList();
    const pane = $('[data-pane]');
    pane.innerHTML = `${BACK}<div class="head"><div><h2>Website visitors</h2><p>Loading…</p></div></div>`;
    let s;
    try { s = await api(`/stats?days=${days}`, undefined); }
    catch (ex) { if (!signal.aborted) pane.querySelector('.head p').textContent = ex.message; return; }
    if (signal.aborted) return;   // he has opened something else while this was loading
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
    if (b.dataset.open) {
      if (!form || form.slug !== b.dataset.open) {   // already open: as he left it
        if (!mayLeave()) return;
        renderOne(b.dataset.open);
      }
      return revealPane();
    }
    if (b.dataset.show) {
      try { await api('/listing/visibility', { slug: b.dataset.show, hidden: false }); markDirty(b.dataset.show); toast('Back on the website once you Publish.'); await refresh(); }
      catch (ex) { toast(ex.message, 'bad'); }
    }
  });

  /* ---------- publish ---------- */
  $('[data-publish]').addEventListener('click', async (e) => {
    const btn = e.currentTarget;
    if (batches.size) return toast('Photographs are still going up. Publish when they have finished.', 'bad');
    if (form && touched(form)) return toast('Press Save changes first. What you changed on this property is not saved yet.', 'bad');
    btn.disabled = true; btn.textContent = 'Publishing…';
    const going = dirty; dirty = new Set();   // anything saved from here on is not in this publish
    let done = false;
    try {
      const r = await api('/publish', {});
      $('[data-log-body]').innerHTML = r.steps.map((s) =>
        `<p class="step" data-ok="${s.ok}">${s.ok ? '✓' : '✕'} ${esc(s.step)}</p><pre>${esc((s.out || '').trim() || 'nothing to report')}</pre>`).join('');
      $('[data-log]').showModal();
      done = r.ok;
      if (r.ok) toast('The website is up to date.'); else toast('Something failed — see the details.', 'bad');
    } catch (ex) { toast(ex.message, 'bad'); }
    if (!done) going.forEach((slug) => dirty.add(slug));
    showPending();
    btn.disabled = false; btn.textContent = 'Publish to the website';
  });
})();
