/* #TOGETHERBAND Product Design Studio: seed bracelet variants and their A4 spec sheets.
   A variant is a repeating pattern of seeds (shape + colour). Each bracelet size is filled
   with as many seeds as fit round its inside diameter, after the Humanium Metal bead. */
(function () {
  'use strict';
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const STORE = 'tb-design-studio-v1';
  const IMG = '../assets/img/';
  const framed = (() => { try { return window.top !== window.self; } catch (e) { return true; } })();

  // ---------- reference data: the Açaí range spec sheets ----------
  const ACAI_COLOURS = [
    ['1', '#D70B3D'], ['2', '#C9A01E'], ['3', '#2E682F'], ['4', '#9A1828'], ['5', '#DA1516'], ['6', '#91C5BC'], ['7', '#D5BA2F'],
    ['8', '#77151F'], ['9', '#D74E17'], ['10', '#E6354F'], ['11', '#BF7D2F'], ['12', '#A36525'], ['13', '#526E4F'], ['14', '#3E7C9D'],
    ['15', '#748F2B'], ['16', '#38546A'], ['17', '#1A2940']
  ].map(([n, hex]) => ({ id: 'c' + n, name: n, hex })).concat([
    { id: 'black', name: 'Black', hex: '#2D2C29' },
    { id: 'natural', name: 'Natural', hex: '#C9B99E' }
  ]);
  const METAL = { id: 'metal', name: 'Metal' };
  const SHAPES = () => ({
    round: { label: 'Round', size: 0.8, along: 0.8, photo: IMG + 'acai/round.jpg' },
    square: { label: 'Square', size: 0.7, along: 0.55, photo: IMG + 'acai/square.jpg' },
    cylinder: { label: 'Cylinder', size: 0.9, along: 0.42, photo: IMG + 'acai/cylinder.jpg' }
  });
  const SHAPE_KEYS = ['round', 'square', 'cylinder'];

  function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; return ((s >>> 0) % 100000) / 100000; }; }
  function mixPattern(colours, shapes, natRound, seed, len) {
    const r = rng(seed || Date.now());
    const out = [];
    if (!colours.length) return out;
    for (let i = 0; i < (len || 48); i++) {
      let c, tries = 0;
      do { c = colours[Math.floor(r() * colours.length)]; tries++; } while (colours.length > 1 && out.length && out[out.length - 1].c === c && tries < 20);
      const s = natRound && c === 'natural' ? 'round' : shapes[Math.floor(r() * shapes.length)] || 'round';
      out.push({ s, c });
    }
    return out;
  }
  /* Açaí bands are stretch bands, made in Small and Medium (togetherband.org inside diameters:
     Small 4.7 cm, Medium 5.2 cm). A size may also carry fits: [min, max] for a range it covers,
     with d the inside diameter it is strung at (sets the seed count and drawing). */
  const defaultSizes = () => [
    { id: 's', label: 'Small', d: 4.7 },
    { id: 'm', label: 'Medium', d: 5.2 }
  ];
  // Collections saved with earlier default sizes (Small/Large, then Small–Medium/Medium–Large) move to Small and Medium.
  function migrate(c) {
    const ids = (c.sizes || []).map(s => s.id + ':' + s.d).join(',');
    if (ids !== 's:4.7,l:5.7' && ids !== 'sm:4.95,ml:5.45') return c;
    const map = { s: 's', l: 'm', sm: 's', ml: 'm' };
    c.sizes = defaultSizes();
    (c.variants || []).forEach(v => { v.sizes = (v.sizes || []).map(id => map[id] || id); });
    return c;
  }
  const fitsTxt = s => s.fits && s.fits.length === 2 ? `${s.fits[0]}–${s.fits[1]}` : String(s.d);
  function newVariant(o) {
    return Object.assign({ id: uid(), name: 'New variant', code: '', note: '', metal: true, sizes: ['s', 'm'], pattern: [{ s: 'round', c: 'natural' }] }, o || {});
  }
  function newCollection(o) {
    return Object.assign({
      id: uid(), updated: Date.now(), name: 'New collection',
      sizes: defaultSizes(),
      shapes: SHAPES(), colours: ACAI_COLOURS.map(c => Object.assign({}, c)),
      variants: [newVariant({ name: 'Natural', code: 'NAT', pattern: [{ s: 'round', c: 'natural' }] })], active: 0
    }, o || {});
  }
  function sampleCollections() {
    // The three sheets in ACAI_BRACELETS_SPECS: black, natural, and the multicolour mix.
    const brights = ACAI_COLOURS.filter(c => /^c\d/.test(c.id)).map(c => c.id);
    const mix = mixPattern(brights, ['square', 'cylinder'], true, 20251, 48);
    for (let i = 3; i < mix.length; i += 4) mix[i] = { s: 'round', c: 'natural' };
    return [newCollection({
      name: 'Amazônia Açaí Range', subtitle: 'Sateré-Mawé', fileName: 'Togetherband-acai-classic-pulseira-spec',
      classics: 3,
      variants: classicVariants().concat([
        newVariant({ name: 'Multicolour', code: 'ACAI-MIX', note: 'Both sizes have natural coloured round seeds', pattern: mix })
      ])
    })];
  }
  /* Classic Açaí #TOGETHERBANDs: round seeds in one colour with the Humanium Metal bead.
     The numbered seed colours follow the UN Goal numbers (13 green, 17 blue, 4 red, 8 bordeaux). */
  const CLASSICS = [['Black', 'BLK', 'black'], ['Natural', 'NAT', 'natural'], ['Goal 13 Green', 'G13', 'c13'],
    ['Goal 17 Blue', 'G17', 'c17'], ['Goal 4 Red', 'G04', 'c4'], ['Goal 8 Bordeaux', 'G08', 'c8']];
  // Classic Multicolour: every numbered seed colour, round, in order 1–17 clockwise from the metal bead.
  // Each colour appears once; natural round seeds, spaced evenly, are the only repeats.
  const MIX_NOTE = 'Colours 1 to 17 each appear once, clockwise from the metal bead. Natural seeds are spaced evenly between them';
  const classicMix = () => newVariant({ name: 'Classic Multicolour', code: 'ACAI-CL-MIX', note: MIX_NOTE,
    spacer: { s: 'round', c: 'natural' },
    pattern: ACAI_COLOURS.filter(x => /^c\d+$/.test(x.id)).map(x => ({ s: 'round', c: x.id })) });
  const classicVariants = () => CLASSICS.map(([n, code, c]) => newVariant({ name: 'Classic ' + n, code: 'ACAI-CL-' + code, pattern: [{ s: 'round', c }] })).concat([classicMix()]);
  // Add the Classic set to a saved Açaí range once; the earlier plain Black and Natural become Classic Black and Natural.
  function addClassics(c) {
    if (!/a[cç]a[ií]/i.test(c.name || '')) return c;
    if (c.classics === 2) {
      // Classic Multicolour gained evenly spaced natural seeds; update it if it is still as first made.
      c.classics = 3;
      const m = c.variants.find(v => v.code === 'ACAI-CL-MIX');
      if (m && !m.spacer && /^Seeds run in colour order 1 to 17/.test(m.note || '')) { m.spacer = { s: 'round', c: 'natural' }; m.note = MIX_NOTE; }
      return c;
    }
    if (c.classics === true) {
      // Saved before Classic Multicolour existed: add it after the last Classic.
      c.classics = 3;
      if (!c.variants.some(v => v.code === 'ACAI-CL-MIX')) {
        const last = c.variants.map(v => /^ACAI-CL-/.test(v.code)).lastIndexOf(true);
        c.variants.splice(last + 1, 0, classicMix());
      }
      return c;
    }
    if (c.classics) return c;
    c.classics = 3;
    const plain = { 'ACAI-BLK': 'black', 'ACAI-NAT': 'natural' };
    c.variants = c.variants.filter(v => !(plain[v.code] && (v.pattern || []).length === 1 && v.pattern[0].c === plain[v.code] && v.pattern[0].s === 'round'));
    const have = new Set(c.variants.map(v => v.code));
    c.variants = classicVariants().filter(v => !have.has(v.code)).concat(c.variants);
    c.active = 0;
    return c;
  }

  // The range was renamed: a saved collection still called "Açaí range" takes the new name and subtitle.
  function rename(c) {
    if (/^a[cç]a[ií] range$/i.test((c.name || '').trim()) && !c.subtitle) { c.name = 'Amazônia Açaí Range'; c.subtitle = 'Sateré-Mawé'; }
    // Spelling corrections: Amazônia (as on togetherband.org) and Sateré-Mawé.
    if (c.name === 'Amazonia Açaí Range') c.name = 'Amazônia Açaí Range';
    if (c.subtitle === 'Sataré-Mawé') c.subtitle = 'Sateré-Mawé';
    if (c.name === 'Amazônia Açaí Range' && !c.fileName) c.fileName = 'Togetherband-acai-classic-pulseira-spec';
    return c;
  }

  // ---------- state ----------
  let cols = load();
  let cur = cols[0];
  let brush = { s: 'round', c: 'natural' };
  let mixSel = { colours: null, shapes: ['square', 'cylinder'] };
  function load() {
    try {
      const d = JSON.parse(localStorage.getItem(STORE) || 'null');
      if (d && Array.isArray(d.cols) && d.cols.length) {
        const list = d.cols.map(c => rename(addClassics(migrate(newCollection(c)))));
        const i = list.findIndex(c => c.id === d.current);
        if (i > 0) list.unshift(list.splice(i, 1)[0]);
        return list;
      }
    } catch (e) { /* storage unavailable */ }
    return sampleCollections();
  }
  let saveT;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => {
      try {
        localStorage.setItem(STORE, JSON.stringify({ current: cur.id, cols }));
        $('#savedNote').textContent = 'Saved in this browser · ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
      } catch (e) { $('#savedNote').textContent = 'Not saved: this browser blocked storage. Use “Save / load file” to keep a copy.'; }
    }, 300);
  }
  const variant = () => cur.variants[Math.max(0, Math.min(cur.variants.length - 1, cur.active || 0))];
  const colour = (c, id) => id === 'metal' ? METAL : (c.colours.find(x => x.id === id) || { id, name: '?', hex: '#999999' });
  const shape = (c, k) => c.shapes[k] || c.shapes.round;

  // ---------- geometry ----------
  const GAP = 0.02; // cm of string left between seeds, at least
  /* Seeds round one bracelet: each with its pattern index (-1 = metal bead) and angle. */
  function layout(c, v, size) {
    const rc = size.d / 2 + 0.4;
    const circ = 2 * Math.PI * rc;
    const items = [];
    let used = 0;
    if (v.metal) { items.push({ s: 'round', c: 'metal', pi: -1, w: 0.8 }); used += 0.8; }
    const pat = v.pattern || [];
    const sp = v.spacer;
    if (sp && pat.length) return spaced(c, v, items, used, circ, rc);
    for (let k = 0; pat.length && k < 400; k++) {
      const b = pat[k % pat.length];
      const w = Number(shape(c, b.s).along) || 0.8;
      if (used + w + GAP * (items.length + 1) > circ) break;
      items.push({ s: b.s, c: b.c, pi: k % pat.length, w });
      used += w;
    }
    return place(items, used, circ, rc);
  }
  function place(items, used, circ, rc) {
    const gap = items.length ? (circ - used) / items.length : 0;
    let pos = 0;
    items.forEach((it, i) => {
      if (i) pos += items[i - 1].w / 2 + gap + it.w / 2;
      it.a = -Math.PI / 2 + pos / rc;
    });
    return items;
  }
  /* Pattern used once, with spacer seeds (v.spacer) filling the rest of the string, spread evenly round
     the whole bracelet: spacer j sits at slot round(T × (j + ½) / k) of the T slots, the metal bead at slot 0. */
  function spaced(c, v, items, used, circ, rc) {
    const pat = v.pattern, sp = v.spacer;
    const wOf = b => Number(shape(c, b.s).along) || 0.8;
    const base = items.length;
    let patW = 0, n = 0;
    for (; n < pat.length; n++) { const w = wOf(pat[n]); if (used + patW + w + GAP * (base + n + 1) > circ) break; patW += w; }
    let k = 0;
    const ws = wOf(sp);
    while (k < 400 && used + patW + ws * (k + 1) + GAP * (base + n + k + 1) <= circ) k++;
    const T = base + n + k;
    const slots = new Set();
    for (let j = 0; j < k; j++) { let x = Math.round(T * (j + 0.5) / k) % T; while (x < base || slots.has(x)) x = (x + 1) % T; slots.add(x); }
    let pi = 0;
    for (let x = base; x < T; x++) {
      if (slots.has(x)) items.push({ s: sp.s, c: sp.c, pi: -2, w: ws });
      else { const b = pat[pi]; items.push({ s: b.s, c: b.c, pi, w: wOf(b) }); pi++; }
    }
    return place(items, used + patW + ws * k, circ, rc);
  }
  const sizesOf = (c, v) => c.sizes.filter(s => (v.sizes || []).includes(s.id));

  // ---------- drawing ----------
  function metalDefs(id) {
    return `<radialGradient id="${id}" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ffffff"/><stop offset=".35" stop-color="#d9dcdf"/><stop offset=".7" stop-color="#9a9fa5"/><stop offset="1" stop-color="#6d7277"/></radialGradient>`;
  }
  function seedSVG(c, b, x, y, deg, mid) {
    const sh = shape(c, b.s);
    const fill = b.c === 'metal' ? `url(#${mid})` : colour(c, b.c).hex;
    const stroke = b.c === 'metal' ? ' stroke="#55595e" stroke-width=".03"' : b.c === 'natural' ? ' stroke="#9E8676" stroke-width=".03"' : '';
    const size = Number(sh.size) || 0.8, along = Number(sh.along) || 0.8;
    const data = b.pi != null ? ` data-pi="${b.pi}"` : '';
    if (b.s === 'round' || b.c === 'metal' && b.pi === -1) return `<circle class="seed" cx="${x.toFixed(3)}" cy="${y.toFixed(3)}" r="${(b.pi === -1 ? 0.4 : size / 2).toFixed(3)}" fill="${fill}"${stroke}${data}/>`;
    const rx = b.s === 'cylinder' ? along * 0.45 : Math.min(along, size) * 0.16;
    return `<rect class="seed" x="${(-along / 2).toFixed(3)}" y="${(-size / 2).toFixed(3)}" width="${along.toFixed(3)}" height="${size.toFixed(3)}" rx="${rx.toFixed(3)}" fill="${fill}"${stroke}${data} transform="translate(${x.toFixed(3)} ${y.toFixed(3)}) rotate(${deg.toFixed(2)})"/>`;
  }
  let gidN = 0;
  function ringSVG(c, v, size, ext) {
    const mid = 'mtl' + (++gidN), aid = 'arw' + gidN;
    const r0 = size.d / 2;
    const seeds = layout(c, v, size).map(it => {
      const radial = it.pi === -1 ? 0.8 : Number(shape(c, it.s).size) || 0.8;
      const rc = r0 + radial / 2;
      return seedSVG(c, it, Math.cos(it.a) * rc, Math.sin(it.a) * rc, it.a * 180 / Math.PI - 90, mid);
    }).join('');
    const k = r0 * 0.97 / Math.SQRT2;
    const lab = `${fitsTxt(size)} CM`;
    return `<svg class="ring" viewBox="${-ext} ${-ext} ${ext * 2} ${ext * 2}" role="img" aria-label="${esc(size.label)} bracelet, ${esc(lab)} inside diameter">` +
      `<defs>${metalDefs(mid)}<marker id="${aid}" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="5" markerHeight="5" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" fill="#1EA7DB"/></marker></defs>` +
      `<circle r="${r0}" fill="none" stroke="#7FD0EC" stroke-width=".025"/>` +
      `<line x1="${-k}" y1="${k}" x2="${k}" y2="${-k}" stroke="#1EA7DB" stroke-width=".035" marker-start="url(#${aid})" marker-end="url(#${aid})"/>` +
      `<text x="0" y="-0.16" transform="rotate(-45)" text-anchor="middle" font-size=".36" fill="#1EA7DB" font-family="Jost, sans-serif" letter-spacing=".02">${esc(lab)}</text>` +
      seeds + `</svg>`;
  }
  // Line drawings of each seed shape, in the spec sheet's red.
  function shapeDrawing(k) {
    const R = '#E30613';
    const body = {
      round: `<circle cx="50" cy="44" r="34" fill="none" stroke="${R}" stroke-width="2.6"/><ellipse cx="50" cy="20" rx="7" ry="3.6" fill="none" stroke="${R}" stroke-width="2.2"/>`,
      square: `<ellipse cx="50" cy="20" rx="32" ry="9" fill="none" stroke="${R}" stroke-width="2.6"/><path d="M18 20V68a32 9 0 0 0 64 0V20" fill="none" stroke="${R}" stroke-width="2.6"/><ellipse cx="50" cy="19" rx="6" ry="2.6" fill="none" stroke="${R}" stroke-width="2.2"/>`,
      cylinder: `<path d="M12 32c0-11 17-16 38-16s38 5 38 16v18c0 11-17 16-38 16S12 61 12 50z" fill="none" stroke="${R}" stroke-width="2.6"/><path d="M22 31c8 5 48 5 56 0" fill="none" stroke="${R}" stroke-width="1.8"/><ellipse cx="50" cy="25" rx="6" ry="2.4" fill="none" stroke="${R}" stroke-width="2.2"/>`
    }[k] || '';
    return `<svg class="sh-draw" viewBox="0 0 100 80" aria-hidden="true">${body}</svg>`;
  }
  const dimArrow = (txt) => `<div class="sh-dim"><svg viewBox="0 0 100 10" aria-hidden="true"><path d="M2 5H98" stroke="#E30613" stroke-width="2"/><path d="M0 5L11 0V10zM100 5L89 0V10z" fill="#E30613"/></svg><span>${esc(txt)}</span></div>`;
  const dot = (c, id, cls) => {
    if (id === 'metal') return `<i class="dot dot-metal ${cls || ''}"></i>`;
    const col = colour(c, id);
    return `<i class="dot ${cls || ''}${id === 'natural' ? ' dot-nat' : ''}" style="background:${col.hex}"></i>`;
  };
  // "colour 13", "black", "metal": how a seed colour reads in a sentence.
  const seedWord = (c, id) => { if (id === 'metal') return 'metal'; const n = colour(c, id).name; return /^\d+$/.test(n) ? 'colour ' + n : n.toLowerCase(); };
  const cm = n => (Math.round(Number(n) * 100) / 100) + ' CM';

  /* The spec sheet: A4 landscape, laid out like the Açaí range artwork. */
  function sheet(c, v, i) {
    const sizes = sizesOf(c, v);
    const ext = Math.max.apply(null, c.sizes.map(s => s.d)) / 2 + 1.05;
    const used = { shapes: [], colours: [] };
    (v.pattern || []).concat(v.spacer ? [v.spacer] : []).forEach(b => {
      if (!used.shapes.includes(b.s)) used.shapes.push(b.s);
      if (!used.colours.includes(b.c)) used.colours.push(b.c);
    });
    // Count only the seeds that are actually strung on some size.
    const lays = sizes.map(s => ({ s, items: layout(c, v, s) }));
    const onRing = new Set(); lays.forEach(l => l.items.forEach(it => onRing.add(it.c + '|' + it.s)));
    const shapesShown = SHAPE_KEYS.concat(Object.keys(c.shapes).filter(k => !SHAPE_KEYS.includes(k))).filter(k => used.shapes.includes(k));
    const colsShown = c.colours.filter(x => used.colours.includes(x.id)).map(x => x.id).concat(v.metal || used.colours.includes('metal') ? ['metal'] : []);
    const shapeBox = shapesShown.map(k => {
      const sh = shape(c, k);
      return `<div class="sh"><div class="sh-l">${esc(sh.label.toUpperCase())}</div><div class="sh-row">${sh.photo ? `<img class="sh-photo" src="${esc(sh.photo)}" alt="${esc(sh.label)} açaí seeds">` : ''}` +
        `<div class="sh-fig">${shapeDrawing(k)}${dimArrow(cm(sh.size))}</div></div></div>`;
    }).join('');
    const colourBox = colsShown.map(id => `<div class="sw-i">${dot(c, id)}<span>${esc(id === 'metal' ? 'METAL' : colour(c, id).name.toUpperCase())}</span></div>`).join('');
    const counts = lays.map(({ s, items }) => {
      const g = {};
      items.forEach(it => { const k = it.pi === -1 ? 'metal|bead' : it.c + '|' + it.s; g[k] = (g[k] || 0) + 1; });
      const order = k => { const [cid, sk] = k.split('|'); return cid === 'metal' && sk === 'bead' ? -1 : (c.colours.findIndex(x => x.id === cid) + 1 || 999) * 10 + Object.keys(c.shapes).indexOf(sk); };
      const chips = Object.entries(g).sort((x, y) => order(x[0]) - order(y[0])).map(([k, n]) => {
        const [cid, sk] = k.split('|');
        return `<span class="cnt">${dot(c, cid, 'dot-s')}<b>${n}</b>${sk === 'bead' ? 'metal bead' : esc(seedWord(c, cid) + ' ' + shape(c, sk).label.toLowerCase())}</span>`;
      }).join('');
      return `<div class="cnt-row"><div class="cnt-h">${esc(s.label.toUpperCase())} <span>${items.length} pieces</span></div><div class="cnt-l">${chips}</div></div>`;
    }).join('');
    const date = new Date().toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
    return `<div class="dsh"><div class="dsh-in">` +
      `<header class="dsh-head"><div class="dsh-brand"><img src="${IMG}togetherband-sdg-logo.png" alt="#TOGETHERBAND"><span>${esc((c.name || '').toUpperCase())}</span>${(c.subtitle || '').trim() ? `<span class="dsh-sub">${esc(c.subtitle.trim().toUpperCase())}</span>` : ''}</div>` +
      `<div class="dsh-meta"><b>${esc((v.name || '').toUpperCase())}</b><span>${v.code ? 'Ref ' + esc(v.code) + ' · ' : ''}${date}</span></div></header>` +
      `<div class="dsh-body"><div class="dsh-side">` +
      `<section class="box"><h3>SEED SHAPE:</h3><div class="box-in sh-list sh-n${shapesShown.length}">${shapeBox || '<p class="dsh-empty">No seeds yet</p>'}</div></section>` +
      `<section class="box"><h3>SEED COLOURS:</h3><div class="box-in sw-grid">${colourBox}</div></section></div>` +
      `<div class="dsh-main"><div class="rings" style="--n:${Math.max(1, sizes.length)}">` +
      sizes.map(s => `<figure class="ring-f"><figcaption><b>${esc(s.label.toUpperCase())}</b><span>DIAMETER: ${esc(fitsTxt(s))} CM</span>${s.fits ? `<small>Strung at ${esc(cm(s.d).toLowerCase())}</small>` : ''}</figcaption>${ringSVG(c, v, s, ext)}</figure>`).join('') + `</div>` +
      (v.note ? `<p class="dsh-note">${esc(v.note).replace(/\n/g, '<br>')}</p>` : '') +
      (lays.length ? `<div class="cnts"><h4>PIECES PER BRACELET</h4>${counts}</div>` : '') +
      `</div></div></div></div>`;
  }

  // ---------- editor ----------
  function renderEditor() {
    const c = cur, v = variant();
    $('#colSelect').innerHTML = cols.map(x => `<option value="${x.id}">${esc(x.name)}</option>`).join('');
    $('#colSelect').value = c.id;
    $('#vlist').innerHTML = c.variants.map((x, i) => {
      const sw = (x.pattern || []).slice(0, 8).map(b => dot(c, b.c, 'dot-s')).join('');
      return `<button type="button" class="vbtn" data-vi="${i}" aria-pressed="${i === (c.active || 0)}"><span class="vbtn-sw">${sw}</span><span class="vbtn-n">${esc(x.name || 'Variant')}</span><span class="vbtn-c">${esc(x.code || '')}</span></button>`;
    }).join('');
    $('#delVar').disabled = c.variants.length < 2;
    $('#upVar').disabled = !(c.active > 0);
    $$('[data-v]').forEach(el => {
      if (el === document.activeElement && el.type !== 'checkbox') return;
      const val = v[el.dataset.v];
      if (el.type === 'checkbox') el.checked = !!val; else el.value = val == null ? '' : val;
    });
    $$('[data-c]').forEach(el => { if (el !== document.activeElement) el.value = c[el.dataset.c] || ''; });
    $('#v-sizes').innerHTML = c.sizes.map(s => `<label><input type="checkbox" data-size="${s.id}"${(v.sizes || []).includes(s.id) ? ' checked' : ''}> ${esc(s.label)} (${esc(fitsTxt(s))} cm)</label>`).join('');
    $('#brushShape').innerHTML = Object.entries(c.shapes).map(([k, s]) => `<button type="button" data-bs="${k}" aria-pressed="${brush.s === k}">${esc(s.label)}</button>`).join('');
    $('#brushColour').innerHTML = c.colours.concat([METAL]).map(x => `<button type="button" class="pal-b" data-bc="${x.id}" aria-pressed="${brush.c === x.id}" title="${esc(x.name)}">${dot(c, x.id)}<span>${esc(x.name)}</span></button>`).join('');
    $('#pat').innerHTML = (v.pattern || []).map((b, i) => `<button type="button" class="pat-b pat-${b.s}" data-pi="${i}" title="${i + 1}: ${esc(colour(c, b.c).name)} ${esc(shape(c, b.s).label.toLowerCase())}" style="${b.c === 'metal' ? '' : `background:${colour(c, b.c).hex}`}"${b.c === 'metal' ? ' data-metal' : ''}></button>`).join('');
    $('#patCount').textContent = `· ${(v.pattern || []).length} seed${(v.pattern || []).length === 1 ? '' : 's'}, ${v.spacer ? 'used once' : 'repeated'}`;
    $('#spacerOn').checked = !!v.spacer;
    $('#spacerSw').innerHTML = v.spacer ? `${dot(c, v.spacer.c, 'dot-s')} ${esc(seedWord(c, v.spacer.c))} ${esc(shape(c, v.spacer.s).label.toLowerCase())}` : 'seeds of the chosen shape and colour';
    $('#spacerSet').hidden = !v.spacer || (v.spacer.c === brush.c && v.spacer.s === brush.s);
    if (!mixSel.colours) mixSel.colours = c.colours.filter(x => /^c\d/.test(x.id)).map(x => x.id);
    $('#mixColours').innerHTML = c.colours.concat([METAL]).map(x => `<button type="button" class="pal-b" data-mc="${x.id}" aria-pressed="${mixSel.colours.includes(x.id)}" title="${esc(x.name)}">${dot(c, x.id)}<span>${esc(x.name)}</span></button>`).join('');
    $('#mixShapes').innerHTML = Object.entries(c.shapes).map(([k, s]) => `<label><input type="checkbox" data-ms="${k}"${mixSel.shapes.includes(k) ? ' checked' : ''}> ${esc(s.label)}</label>`).join('');
    renderCollectionRows();
  }
  function renderCollectionRows() {
    const c = cur;
    const focusIn = el => el.contains(document.activeElement);
    if (!focusIn($('#sizes'))) $('#sizes').innerHTML = c.sizes.map((s, i) => `<div class="row" data-si="${i}">
      <input type="text" data-sf="label" value="${esc(s.label)}" aria-label="Size name">
      <button type="button" class="linkbtn" data-sdel${c.sizes.length < 2 ? ' disabled' : ''}>Remove</button></div>
      <div class="row row-sub" data-si="${i}">
      <label>Fits <input type="number" data-sf="f0" value="${s.fits ? s.fits[0] : ''}" min="2" max="12" step="0.05" aria-label="${esc(s.label)} smallest inside diameter in cm"></label>–
      <input type="number" data-sf="f1" value="${s.fits ? s.fits[1] : ''}" min="2" max="12" step="0.05" aria-label="${esc(s.label)} largest inside diameter in cm"><span class="unit">cm</span>
      <label>Strung at <input type="number" data-sf="d" value="${s.d}" min="2" max="12" step="0.05" aria-label="${esc(s.label)} inside diameter it is strung at, in cm"></label><span class="unit">cm</span></div>`).join('');
    if (!focusIn($('#shapes'))) $('#shapes').innerHTML = Object.entries(c.shapes).map(([k, s]) => `<div class="row row-shape" data-sk="${k}">
      <span class="row-l">${esc(s.label)}</span>
      <label>Size <input type="number" data-hf="size" value="${s.size}" min="0.2" max="3" step="0.05"></label>
      <label>Thickness <input type="number" data-hf="along" value="${s.along}" min="0.2" max="3" step="0.05"></label></div>`).join('');
    if (!focusIn($('#colours'))) $('#colours').innerHTML = c.colours.map((x, i) => `<div class="row row-col" data-ci="${i}">
      <input type="color" data-cf="hex" value="${x.hex}" aria-label="Colour ${esc(x.name)}">
      <input type="text" data-cf="name" value="${esc(x.name)}" aria-label="Colour name">
      <code>${esc(x.hex.toUpperCase())}</code>
      <button type="button" class="linkbtn" data-cdel${used(x.id) ? ' disabled title="Used in a variant"' : ''}>Remove</button></div>`).join('');
  }
  const used = id => cur.variants.some(v => (v.pattern || []).some(b => b.c === id));

  // ---------- views ----------
  function renderViews() {
    const c = cur, v = variant();
    $('#sheetTitle').textContent = `${c.name} · ${v.name}`;
    const per = sizesOf(c, v).map(s => `${s.label} ${layout(c, v, s).length} pieces`).join(' · ');
    $('#sheetSub').textContent = `${per || 'No sizes selected'}. Click a seed on a bracelet to paint it with the chosen shape and colour.`;
    $('#sheet').innerHTML = sheet(c, v, c.active || 0);
    $('#allSub').textContent = `${c.variants.length} variant${c.variants.length === 1 ? '' : 's'} · prints one A4 landscape sheet each. Click a sheet to edit it.`;
    $('#all').innerHTML = c.variants.map((x, i) => `<figure class="dsh-fig"><button type="button" class="dsh-btn" data-open="${i}" aria-label="Edit ${esc(x.name)}">${sheet(c, x, i)}</button><figcaption>${esc(x.name)}${x.code ? ' · ' + esc(x.code) : ''}</figcaption></figure>`).join('');
  }
  let raf;
  function changed(noEditor) {
    cur.updated = Date.now();
    if (!noEditor) renderEditor();
    cancelAnimationFrame(raf);
    raf = requestAnimationFrame(renderViews);
    save();
  }

  // ---------- events ----------
  function onInput(e) {
    const t = e.target, c = cur, v = variant();
    if (t.dataset.v) { v[t.dataset.v] = t.type === 'checkbox' ? t.checked : t.value; return changed(); }
    if (t.dataset.c) { c[t.dataset.c] = t.value; return changed(); }
    if (t.dataset.size) {
      const set = new Set(v.sizes || []);
      t.checked ? set.add(t.dataset.size) : set.delete(t.dataset.size);
      v.sizes = c.sizes.map(s => s.id).filter(id => set.has(id));
      return changed();
    }
    if (t.dataset.ms) {
      mixSel.shapes = $$('[data-ms]').filter(x => x.checked).map(x => x.dataset.ms);
      return;
    }
    const sr = t.closest('[data-si]');
    if (sr && t.dataset.sf) {
      const s = c.sizes[Number(sr.dataset.si)];
      if (t.dataset.sf === 'label') s.label = t.value;
      else {
        const n = Number(t.value);
        if (t.value === '' && t.dataset.sf !== 'd') delete s.fits;
        else if (!(n >= 2 && n <= 12)) return;
        else if (t.dataset.sf === 'd') s.d = n;
        else { s.fits = s.fits || [s.d, s.d]; s.fits[t.dataset.sf === 'f0' ? 0 : 1] = n; }
      }
      return changed(true);
    }
    const hr = t.closest('[data-sk]');
    if (hr && t.dataset.hf) { const n = Number(t.value); if (!(n >= 0.2 && n <= 3)) return; c.shapes[hr.dataset.sk][t.dataset.hf] = n; return changed(true); }
    const cr = t.closest('[data-ci]');
    if (cr && t.dataset.cf) {
      const x = c.colours[Number(cr.dataset.ci)];
      x[t.dataset.cf] = t.value;
      if (t.dataset.cf === 'hex') $('code', cr).textContent = t.value.toUpperCase();
      if (e.type === 'change') return changed();
      return changed(true);
    }
  }
  function onClick(e) {
    const t = e.target.closest('button');
    if (!t) return;
    const c = cur, v = variant();
    if (t.dataset.vi != null) { c.active = Number(t.dataset.vi); return changed(); }
    if (t.dataset.bs) { brush.s = t.dataset.bs; return renderEditor(); }
    if (t.dataset.bc) { brush.c = t.dataset.bc; return renderEditor(); }
    if (t.dataset.mc) {
      const s = new Set(mixSel.colours);
      s.has(t.dataset.mc) ? s.delete(t.dataset.mc) : s.add(t.dataset.mc);
      mixSel.colours = c.colours.concat([METAL]).map(x => x.id).filter(id => s.has(id));
      return renderEditor();
    }
    if (t.dataset.pi != null && t.closest('#pat')) { v.pattern[Number(t.dataset.pi)] = Object.assign({}, brush); return changed(); }
    if ('sdel' in t.dataset && c.sizes.length > 1) {
      const s = c.sizes.splice(Number(t.closest('[data-si]').dataset.si), 1)[0];
      c.variants.forEach(x => { x.sizes = (x.sizes || []).filter(id => id !== s.id); });
      $('#sizes').innerHTML = ''; return changed();
    }
    if ('cdel' in t.dataset) {
      const i = Number(t.closest('[data-ci]').dataset.ci);
      if (used(c.colours[i].id)) return;
      c.colours.splice(i, 1); $('#colours').innerHTML = ''; return changed();
    }
  }
  function bind() {
    const ed = $('#editor');
    ed.addEventListener('input', onInput);
    ed.addEventListener('change', onInput);
    ed.addEventListener('click', onClick);
    $('#addVar').onclick = () => { cur.variants.push(newVariant({ name: 'Variant ' + (cur.variants.length + 1), sizes: cur.sizes.map(s => s.id), pattern: [Object.assign({}, brush)] })); cur.active = cur.variants.length - 1; changed(); $('#v-name').focus(); $('#v-name').select(); };
    $('#dupVar').onclick = () => { const v = variant(); cur.variants.splice(cur.active + 1, 0, JSON.parse(JSON.stringify(Object.assign({}, v, { id: uid(), name: v.name + ' copy', code: v.code ? v.code + '-2' : '' })))); cur.active++; changed(); };
    $('#upVar').onclick = () => { const i = cur.active; if (i > 0) { cur.variants.splice(i - 1, 0, cur.variants.splice(i, 1)[0]); cur.active = i - 1; changed(); } };
    $('#delVar').onclick = () => { if (cur.variants.length < 2) return; if ($('#delVar').dataset.arm !== '1') { $('#delVar').dataset.arm = '1'; $('#delVar').textContent = 'Click again to remove'; setTimeout(() => { $('#delVar').dataset.arm = ''; $('#delVar').textContent = 'Remove'; }, 3000); return; } $('#delVar').dataset.arm = ''; $('#delVar').textContent = 'Remove'; cur.variants.splice(cur.active, 1); cur.active = Math.max(0, cur.active - 1); changed(); };
    $('#patAdd').onclick = () => { variant().pattern.push(Object.assign({}, brush)); changed(); };
    $('#patDel').onclick = () => { const p = variant().pattern; if (p.length > 1) { p.pop(); changed(); } };
    $('#patFill').onclick = () => { variant().pattern = [Object.assign({}, brush)]; changed(); };
    $('#spacerOn').onchange = e => { const v = variant(); if (e.target.checked) v.spacer = Object.assign({}, brush); else delete v.spacer; changed(); };
    $('#spacerSet').onclick = () => { variant().spacer = Object.assign({}, brush); changed(); };
    $('#mixGo').onclick = () => {
      if (!mixSel.colours.length || !mixSel.shapes.length) { $('#savedNote').textContent = 'Tick at least one colour and one shape to mix.'; return; }
      variant().pattern = mixPattern(mixSel.colours, mixSel.shapes, $('#mixNatRound').checked, Math.floor(Math.random() * 1e9), 48);
      changed();
    };
    $('#addSize').onclick = () => { const id = uid(); const last = cur.sizes[cur.sizes.length - 1]; const d = Math.round(((last ? last.d : 5) + 0.5) * 100) / 100; cur.sizes.push({ id, label: 'Size ' + (cur.sizes.length + 1), d, fits: [Math.round((d - 0.25) * 100) / 100, Math.round((d + 0.25) * 100) / 100] }); $('#sizes').innerHTML = ''; changed(); };
    $('#addColour').onclick = () => { const n = cur.colours.filter(x => /^c\d/.test(x.id)).length + 1; cur.colours.push({ id: 'c' + uid(), name: String(n), hex: '#888888' }); $('#colours').innerHTML = ''; changed(); };

    // Paint seeds straight on the bracelet drawing.
    $('#sheet').addEventListener('click', e => {
      const s = e.target.closest('[data-pi]');
      if (!s || Number(s.dataset.pi) < 0) return;
      variant().pattern[Number(s.dataset.pi)] = Object.assign({}, brush);
      changed();
    });
    $('#all').addEventListener('click', e => { const b = e.target.closest('[data-open]'); if (b) { cur.active = Number(b.dataset.open); location.hash = '#sheet'; changed(); } });

    $('#colSelect').onchange = e => { cur = cols.find(x => x.id === e.target.value) || cols[0]; mixSel.colours = null; changed(); };
    $('#newCol').onclick = () => { const c = newCollection(); cols.unshift(c); cur = c; changed(); $$('.sec')[3].open = true; $('#c-name').focus(); $('#c-name').select(); };
    $('#dupCol').onclick = () => { const c = newCollection(JSON.parse(JSON.stringify(cur))); c.id = uid(); c.name = cur.name + ' copy'; cols.unshift(c); cur = c; changed(); };
    $('#delCol').onclick = () => {
      const b = $('#delCol');
      if (b.dataset.arm !== '1') { b.dataset.arm = '1'; b.textContent = 'Click again to delete'; setTimeout(() => { b.dataset.arm = ''; b.textContent = 'Delete'; }, 3000); return; }
      b.dataset.arm = ''; b.textContent = 'Delete';
      cols = cols.filter(x => x.id !== cur.id);
      if (!cols.length) cols = sampleCollections();
      cur = cols[0]; changed();
    };
    $('#dataBtn').onclick = openData;
    $('#exportBtn').onclick = exportImage;
    $('#printOne').onclick = () => printSheets([cur.active || 0]);
    $('#printAll').onclick = () => printSheets(cur.variants.map((x, i) => i));
    $('#modalClose').onclick = () => { $('#modal').hidden = true; };
    $('#modal').addEventListener('click', e => { if (e.target.id === 'modal') $('#modal').hidden = true; });
    document.addEventListener('keydown', e => { if (e.key === 'Escape') $('#modal').hidden = true; });
    $$('[data-standalone]').forEach(el => { el.hidden = framed; });
    window.addEventListener('hashchange', showTab);
  }

  function showTab() {
    const t = (location.hash || '#sheet').slice(1);
    const tab = ['sheet', 'all'].includes(t) ? t : 'sheet';
    $$('[data-panel]').forEach(p => { p.hidden = p.dataset.panel !== tab; });
    $$('[data-tab]').forEach(a => a.setAttribute('aria-selected', String(a.dataset.tab === tab)));
  }

  // Document title while printing: browsers offer it as the PDF file name.
  const fileBase = () => (cur.fileName || '').trim() || `Togetherband-${slug(cur.name)}-spec`;
  function printSheets(idx) {
    $('#printDeck').innerHTML = idx.map(i => `<div class="print-page">${sheet(cur, cur.variants[i], i)}</div>`).join('');
    const title = document.title;
    document.title = idx.length === 1 ? `${fileBase()}-${slug(cur.variants[idx[0]].name.replace(/^classic /i, ''))}` : fileBase();
    window.addEventListener('afterprint', () => { document.title = title; }, { once: true });
    setTimeout(() => window.print(), 300);
  }
  function openModal(title, html) { $('#modalTitle').textContent = title; $('#modalBody').innerHTML = html; $('#modal').hidden = false; $('#modalClose').focus(); }
  const slug = s => String(s || '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase();
  async function exportImage() {
    openModal('Export image', '<p class="hint">Rendering…</p>');
    try {
      if (!window.htmlToImage) throw new Error('Image library did not load');
      const url = await window.htmlToImage.toPng($('#sheet .dsh'), { pixelRatio: 2.5, backgroundColor: '#ffffff', cacheBust: true });
      const name = `${fileBase()}-${slug(variant().name.replace(/^classic /i, ''))}.png`;
      $('#modalBody').innerHTML = `<img class="export-img" src="${url}" alt="Spec sheet for ${esc(variant().name)}">` +
        (framed ? '<p class="hint">Right-click the image and choose “Save image as…”, or press and hold on a phone.</p>' : `<p><a class="btn btn-primary" download="${name}" href="${url}">Download PNG</a></p>`);
    } catch (e) {
      $('#modalBody').innerHTML = `<p>The image could not be created (${esc(e.message || e)}). Use Print / save PDF instead, or take a screenshot.</p>`;
    }
  }
  function openData() {
    const json = JSON.stringify(cur, null, 2);
    openModal('Save or load a collection file', `
      <p>Collections save automatically in this browser. To share one with a colleague or the workshop, save it as a file.</p>
      <div class="data-act">
        ${framed ? '' : '<button class="btn btn-primary" type="button" id="dlJson">Download collection file</button>'}
        <button class="btn" type="button" id="copyJson">Copy collection data</button>
        <label class="btn" for="loadJson">Load collection file</label><input id="loadJson" type="file" accept="application/json,.json" class="sr">
      </div>
      <label for="jsonBox" class="lbl">Collection data (you can also paste data here and press Load pasted data)</label>
      <textarea id="jsonBox" rows="8" spellcheck="false">${esc(json)}</textarea>
      <p><button class="btn" type="button" id="loadPasted">Load pasted data</button> <span class="hint" id="dataMsg"></span></p>`);
    const msg = t => { $('#dataMsg').textContent = t; };
    const dl = $('#dlJson');
    if (dl) dl.onclick = () => { const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([json], { type: 'application/json' })); a.download = `${slug(cur.name)}-designs.json`; a.click(); };
    $('#copyJson').onclick = () => navigator.clipboard.writeText(json).then(() => msg('Copied.')).catch(() => { $('#jsonBox').select(); msg('Press Ctrl+C or ⌘C to copy the selected data.'); });
    const importText = text => {
      try {
        const o = JSON.parse(text);
        if (!o || !Array.isArray(o.variants)) throw new Error();
        const c = newCollection(Object.assign({}, o, { id: uid() }));
        cols.unshift(c); cur = c; $('#modal').hidden = true; changed();
      } catch (e) { msg('That is not a valid collection file.'); }
    };
    $('#loadJson').onchange = e => { const f = e.target.files[0]; if (f) f.text().then(importText); };
    $('#loadPasted').onclick = () => importText($('#jsonBox').value);
  }

  // For automated checks and batch printing.
  window.TBDesign = { sheet: (i) => sheet(cur, cur.variants[i], i), current: () => cur };

  bind();
  showTab();
  renderEditor();
  renderViews();
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(renderViews);
})();
