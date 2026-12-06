/* #TOGETHERBAND Video Studio — a small browser video editor.
   One video track (clips and photos play in order, with crossfades and dips),
   a text track (titles, lower thirds, captions) and a music track.
   Preview and export both draw onto one canvas; export records that canvas plus a
   Web Audio mix with MediaRecorder, in real time. Media files are kept in IndexedDB,
   the edit itself in localStorage, so a project survives a reload. */
(function () {
  'use strict';
  const TB = window.TB || {};
  const R = TB.render;
  const $ = (s, el) => (el || document).querySelector(s);
  const $$ = (s, el) => Array.from((el || document).querySelectorAll(s));
  const esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const cssUrl = s => String(s || '').replace(/['"()\\\s<>&]/g, c => encodeURIComponent(c));
  const uid = () => Math.random().toString(36).slice(2, 10);
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const ease = x => 1 - Math.pow(1 - clamp(x, 0, 1), 3);
  const r2 = v => Math.round(v * 100) / 100;
  const PROJECT_KEY = 'tb-video-project-v1';
  const STUDIO_KEY = 'tb-studio-projects-v1';
  const MIN = 0.2;          // shortest clip, seconds
  const IMG_DUR = 4;        // default photo duration
  const TXT_DUR = 3;

  function fmt(t, short) {
    t = Math.max(0, t || 0);
    const m = Math.floor(t / 60), s = t - m * 60;
    if (short) return m ? `${m}:${String(Math.floor(s)).padStart(2, '0')}` : (Number.isInteger(r2(s)) ? `${Math.round(s)}s` : `${s.toFixed(1)}s`);
    return `${String(m).padStart(2, '0')}:${s.toFixed(2).padStart(5, '0')}`;
  }

  // ---------- built-in library ----------
  const LIB = [
    ['crowd-aerial.jpg', 'Crowd, aerial'], ['ambassador-wall.jpg', 'Ambassador wall'], ['un-general-assembly.jpg', 'UN General Assembly'],
    ['nepal-artisans.jpg', 'Nepal artisans'], ['atelier-kathmandu.jpg', 'Atelier, Kathmandu'], ['atelier-yawanawa.jpg', 'Atelier, Yawanawá'],
    ['yawanawa-community.jpg', 'Yawanawá community'], ['parley-cleanup.jpg', 'Parley clean-up'], ['humanium-metal.jpg', 'Humanium Metal'],
    ['ambassador-bjk.jpg', 'Ambassador'], ['ambassador-db.jpg', 'Ambassador'], ['ambassador-jj.jpg', 'Ambassador'], ['ambassador-lh.jpg', 'Ambassador'],
    ['bands/classic-polished.png', 'Band: Classic polished'], ['bands/classic-gold.png', 'Band: Classic gold'], ['bands/mini-polished.png', 'Band: Mini polished'],
    ['bands/mini-gold.png', 'Band: Mini gold'], ['bands/heart.png', 'Band: Heart']
  ];

  // ---------- media store (IndexedDB) ----------
  const DB = {
    db: null,
    open() {
      return new Promise(res => {
        try {
          const rq = indexedDB.open('tb-video-studio', 1);
          rq.onupgradeneeded = () => rq.result.createObjectStore('media', { keyPath: 'id' });
          rq.onsuccess = () => { this.db = rq.result; res(true); };
          rq.onerror = () => res(false);
        } catch (e) { res(false); }
      });
    },
    tx(mode, fn) {
      if (!this.db) return Promise.resolve(null);
      return new Promise(res => {
        try {
          const t = this.db.transaction('media', mode);
          const rq = fn(t.objectStore('media'));
          t.oncomplete = () => res(rq && rq.result);
          t.onerror = t.onabort = () => res(null);
        } catch (e) { res(null); }
      });
    },
    all() { return this.tx('readonly', s => s.getAll()).then(r => r || []); },
    put(v) { return this.tx('readwrite', s => s.put(v)); },
    del(id) { return this.tx('readwrite', s => s.delete(id)); }
  };

  /** id -> { id, kind: video|image|audio, name, url, dur, w, h, thumb, peaks, rate, img, lib } */
  const media = new Map();

  function probeVideo(url) {
    return new Promise(res => {
      const v = document.createElement('video');
      v.muted = true; v.preload = 'auto'; v.playsInline = true; v.src = url;
      let done = false, fixing = false;
      const out = info => { if (!done) { done = true; v.removeAttribute('src'); v.load(); res(info); } };
      setTimeout(() => out({ dur: isFinite(v.duration) ? v.duration : 0, w: v.videoWidth, h: v.videoHeight }), 10000);
      v.onerror = () => out(null);
      v.onloadedmetadata = () => {
        if (!isFinite(v.duration)) { fixing = true; v.currentTime = 1e7; return; } // some WebM files report no duration
        v.currentTime = Math.min(1, v.duration * 0.25);
      };
      v.onseeked = () => {
        if (fixing) { fixing = false; v.currentTime = Math.min(1, (v.duration || 1) * 0.25); return; }
        out({ dur: v.duration, w: v.videoWidth, h: v.videoHeight, thumb: thumbOf(v, v.videoWidth, v.videoHeight) });
      };
    });
  }
  function probeImage(url) {
    return new Promise(res => {
      const im = new Image();
      im.onload = () => res({ img: im, w: im.naturalWidth, h: im.naturalHeight, thumb: thumbOf(im, im.naturalWidth, im.naturalHeight) });
      im.onerror = () => res(null);
      im.src = url;
    });
  }
  async function probeAudio(blob) {
    try {
      const buf = await blob.arrayBuffer();
      const Ctx = window.OfflineAudioContext || window.webkitOfflineAudioContext;
      const ab = await new Promise((ok, no) => { const p = new Ctx(1, 1, 44100).decodeAudioData(buf, ok, no); if (p && p.catch) p.catch(no); });
      const rate = Math.max(2, Math.min(50, Math.floor(4000 / ab.duration)));
      const n = Math.ceil(ab.duration * rate), d = ab.getChannelData(0), step = Math.floor(ab.sampleRate / rate), peaks = new Array(n);
      for (let i = 0; i < n; i++) {
        let m = 0;
        for (let j = i * step, e = Math.min(d.length, j + step); j < e; j += 16) { const a = Math.abs(d[j]); if (a > m) m = a; }
        peaks[i] = Math.round(m * 100) / 100;
      }
      return { dur: ab.duration, peaks, rate };
    } catch (e) {
      const url = URL.createObjectURL(blob);
      const dur = await new Promise(ok => { const a = new Audio(); a.preload = 'metadata'; a.onloadedmetadata = () => ok(a.duration); a.onerror = () => ok(0); a.src = url; });
      URL.revokeObjectURL(url);
      return dur ? { dur, peaks: null, rate: 0 } : null;
    }
  }
  function thumbOf(src, w, h) {
    try {
      const c = document.createElement('canvas'); c.width = 160; c.height = 90;
      const x = c.getContext('2d'); x.fillStyle = '#2a2627'; x.fillRect(0, 0, 160, 90);
      const s = Math.max(160 / w, 90 / h);
      x.drawImage(src, (160 - w * s) / 2, (90 - h * s) / 2, w * s, h * s);
      return c.toDataURL('image/jpeg', 0.7);
    } catch (e) { return null; }
  }

  async function importFile(file, name) {
    const type = file.type || '';
    const kind = type.startsWith('video') ? 'video' : type.startsWith('image') ? 'image' : type.startsWith('audio') ? 'audio'
      : /\.(mp4|mov|webm|m4v|mkv)$/i.test(file.name || '') ? 'video' : /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(file.name || '') ? 'audio' : null;
    if (!kind) { toast(`${file.name} isn't a video, photo or audio file.`); return null; }
    const url = URL.createObjectURL(file);
    const info = kind === 'video' ? await probeVideo(url) : kind === 'image' ? await probeImage(url) : await probeAudio(file);
    if (!info || (kind !== 'image' && !(info.dur > 0))) { URL.revokeObjectURL(url); toast(`This browser can't play ${file.name}.`); return null; }
    const rec = { id: uid(), kind, name: name || file.name || 'Untitled', dur: info.dur || 0, w: info.w || 0, h: info.h || 0, thumb: info.thumb || null, peaks: info.peaks || null, rate: info.rate || 0, added: Date.now() };
    media.set(rec.id, Object.assign({}, rec, { url, img: info.img || null }));
    DB.put(Object.assign({}, rec, { blob: file }));
    return rec.id;
  }
  async function importFiles(list) {
    const files = Array.from(list || []);
    if (!files.length) return;
    switchBin('mine');
    toast(`Importing ${files.length} file${files.length > 1 ? 's' : ''}…`);
    let first = null;
    for (const f of files) { const id = await importFile(f); if (id && !first) first = id; }
    renderBin();
    if (first) toast('Imported. Double-click a file or press + to add it to the timeline.');
  }
  function registerLibrary() {
    LIB.forEach(([file, name]) => {
      const id = 'lib:' + file;
      const m = { id, kind: 'image', name, url: 'assets/img/' + file, lib: true, w: 0, h: 0, thumb: null, img: null, png: /\.png$/.test(file) };
      media.set(id, m);
      probeImage(m.url).then(i => { if (i) { Object.assign(m, { img: i.img, w: i.w, h: i.h }); requestDraw(); } });
    });
  }
  async function loadMedia() {
    const recs = await DB.all();
    recs.sort((a, b) => (a.added || 0) - (b.added || 0));
    for (const r of recs) {
      if (!r.blob) continue;
      const m = Object.assign({}, r, { url: URL.createObjectURL(r.blob) });
      delete m.blob;
      media.set(r.id, m);
      if (m.kind === 'image') probeImage(m.url).then(i => { if (i) { m.img = i.img; requestDraw(); } });
    }
  }

  // ---------- project ----------
  function blankProject() {
    return {
      v: 1, name: 'Untitled video', aspect: '16:9', res: 720, fps: 30, bg: '#000000', accent: '#C41A2E',
      clips: [], texts: [], audio: [], wm: { mediaId: '', pos: 'br', size: 14, opacity: 90 }
    };
  }
  let P = loadProject();
  function loadProject() {
    try { const s = localStorage.getItem(PROJECT_KEY); if (s) return Object.assign(blankProject(), JSON.parse(s)); } catch (e) { /* storage unavailable */ }
    return blankProject();
  }
  let saveT = 0;
  function save() {
    clearTimeout(saveT);
    saveT = setTimeout(() => { try { localStorage.setItem(PROJECT_KEY, JSON.stringify(P)); } catch (e) { /* full or unavailable */ } }, 300);
  }

  // undo / redo: whole-project JSON snapshots
  const undo = [], redo = [];
  const snap = () => JSON.stringify(P);
  function pushUndo(s) { undo.push(s); if (undo.length > 120) undo.shift(); redo.length = 0; updateUndoBtns(); }
  function change(fn) { const s = snap(); fn(); if (snap() !== s) pushUndo(s); after(); }
  function restore(from, to) {
    if (!from.length) return;
    to.push(snap()); P = JSON.parse(from.pop());
    if (sel && !findSel()) sel = null;
    setCanvasSize(); after(); updateUndoBtns();
  }
  function updateUndoBtns() { $('#undoBtn').disabled = !undo.length; $('#redoBtn').disabled = !redo.length; }

  /** Clamp every item to sane values after an edit. */
  function normalize() {
    P.clips = P.clips.filter(c => media.has(c.mediaId));
    P.audio = P.audio.filter(a => media.has(a.mediaId));
    P.clips.forEach(c => {
      const m = media.get(c.mediaId);
      c.tin = c.tin || { type: 'none', dur: 0.6 };
      c.tin.dur = clamp(+c.tin.dur || 0.6, 0.1, 5);
      c.fo = clamp(+c.fo || 0, 0, 5);
      c.vol = clamp(c.vol == null ? 1 : +c.vol, 0, 2);
      if (m.kind === 'video') {
        const d = m.dur || 0;
        c.in = clamp(+c.in || 0, 0, Math.max(0, d - MIN));
        c.out = clamp(c.out == null ? d : +c.out, c.in + MIN, d || c.in + MIN);
      } else c.dur = clamp(+c.dur || IMG_DUR, MIN, 3600);
    });
    P.texts.forEach(t => { t.start = Math.max(0, +t.start || 0); t.dur = Math.max(MIN, +t.dur || TXT_DUR); t.size = clamp(+t.size || 1, 0.3, 3); });
    P.audio.forEach(a => {
      const d = media.get(a.mediaId).dur || 0;
      a.start = Math.max(0, +a.start || 0);
      a.in = clamp(+a.in || 0, 0, Math.max(0, d - MIN));
      a.out = clamp(a.out == null ? d : +a.out, a.in + MIN, d || a.in + MIN);
      a.vol = clamp(a.vol == null ? 0.8 : +a.vol, 0, 2); a.fi = clamp(+a.fi || 0, 0, 10); a.fo = clamp(+a.fo || 0, 0, 10);
    });
    if (P.wm.mediaId && !media.has(P.wm.mediaId)) P.wm.mediaId = '';
  }

  // ---------- layout ----------
  const clipDur = c => media.get(c.mediaId).kind === 'video' ? c.out - c.in : c.dur;
  let L = []; // [{ c, i, start, end, x (crossfade in), xo (crossfade out) }]
  function layout() {
    L = []; let end = 0;
    P.clips.forEach((c, i) => {
      const d = clipDur(c);
      let x = 0;
      if (i > 0 && c.tin.type === 'cross') x = Math.min(c.tin.dur, d / 2, (L[i - 1].end - L[i - 1].start) / 2);
      const it = { c, i, start: end - x, end: end - x + d, x, xo: 0 };
      if (i > 0) L[i - 1].xo = x;
      L.push(it); end = it.end;
    });
  }
  function total() {
    let t = L.length ? L[L.length - 1].end : 0;
    P.texts.forEach(x => { t = Math.max(t, x.start + x.dur); });
    P.audio.forEach(a => { t = Math.max(t, a.start + a.out - a.in); });
    return t;
  }

  // ---------- canvas ----------
  const cv = $('#canvas'), ctx = cv.getContext('2d');
  const ASPECTS = { '16:9': [16, 9], '9:16': [9, 16], '1:1': [1, 1], '4:5': [4, 5] };
  function dims(res) {
    const [a, b] = ASPECTS[P.aspect] || ASPECTS['16:9'], s = res || P.res;
    return a >= b ? [Math.round(s * a / b / 2) * 2, s] : [s, Math.round(s * b / a / 2) * 2];
  }
  function setCanvasSize() { const [w, h] = dims(); if (cv.width !== w || cv.height !== h) { cv.width = w; cv.height = h; } requestDraw(); }

  function clipAlpha(it, t) {
    const c = it.c, local = t - it.start;
    let a = 1;
    if (it.x > 0 && local < it.x) a = local / it.x;
    else if (c.tin.type === 'black' && local < c.tin.dur) a = local / c.tin.dur;
    const rem = it.end - t;
    if (c.fo > 0 && rem < c.fo) a *= rem / c.fo;
    return clamp(a, 0, 1);
  }
  function clipGain(it, t) {
    let g = clipAlpha(it, t) * it.c.vol;
    if (it.xo > 0 && it.end - t < it.xo) g *= (it.end - t) / it.xo;
    return g;
  }

  function drawSource(src, sw, sh, mode, kb, W, H) {
    if (!sw || !sh) return;
    const cover = Math.max(W / sw, H / sh), contain = Math.min(W / sw, H / sh);
    const put = (s, k, dx) => { const w = sw * s * k, h = sh * s * k; ctx.drawImage(src, (W - w) / 2 + dx, (H - h) / 2, w, h); };
    if (mode === 'blur') {
      ctx.save(); ctx.filter = `blur(${Math.round(Math.min(W, H) / 30)}px) brightness(0.6)`;
      put(cover, 1.08, 0); ctx.restore();
    }
    const s = mode === 'cover' ? cover : contain;
    put(s, kb ? kb.k : 1, kb ? kb.dx : 0);
  }
  function drawClip(it, t, alpha) {
    const c = it.c, m = media.get(c.mediaId), W = cv.width, H = cv.height;
    ctx.save(); ctx.globalAlpha = alpha;
    if (m.kind === 'image') {
      if (m.img) {
        let kb = null;
        if (c.kb) {
          const p = clamp((t - it.start) / (it.end - it.start), 0, 1), dir = it.i % 2 ? -1 : 1;
          kb = { k: dir > 0 ? 1 + 0.1 * p : 1.1 - 0.1 * p, dx: (p - 0.5) * 0.03 * W * dir };
        }
        drawSource(m.img, m.img.naturalWidth, m.img.naturalHeight, c.fit, kb, W, H);
      }
    } else {
      const e = els.get(c.id);
      if (e && e.el.readyState >= 2) drawSource(e.el, e.el.videoWidth, e.el.videoHeight, c.fit, null, W, H);
    }
    ctx.restore();
  }

  function wrap(text, maxW) {
    const out = [];
    String(text || '').split('\n').forEach(par => {
      const words = par.split(/\s+/).filter(Boolean);
      if (!words.length) { out.push(''); return; }
      let line = words[0];
      for (let i = 1; i < words.length; i++) {
        const tryL = line + ' ' + words[i];
        if (ctx.measureText(tryL).width > maxW) { out.push(line); line = words[i]; } else line = tryL;
      }
      out.push(line);
    });
    return out;
  }
  function rrect(x, y, w, h, r) { ctx.beginPath(); if (ctx.roundRect) ctx.roundRect(x, y, w, h, r); else ctx.rect(x, y, w, h); ctx.fill(); }

  function drawText(tx, t) {
    const W = cv.width, H = cv.height, u = Math.min(W, H) / 720, local = t - tx.start;
    const a = Math.min(ease(local / 0.35), ease((tx.dur - local) / 0.35));
    if (a <= 0) return;
    const font = tx.font || 'Oswald', raw = tx.upper ? String(tx.text || '').toUpperCase() : String(tx.text || '');
    const posY = { top: 0.16, middle: 0.5, bottom: 0.84 }[tx.pos || 'middle'];
    ctx.save(); ctx.globalAlpha = a; ctx.textBaseline = 'middle';
    if (tx.style === 'lower') {
      const head = raw.split('\n')[0], rest = String(tx.text || '').split('\n').slice(1);
      const fs1 = 40 * u * tx.size, fs2 = 25 * u * tx.size, padX = 18 * u * tx.size, x0 = W * 0.06 - (1 - a) * 40 * u;
      ctx.font = `600 ${fs1}px "${font}", sans-serif`;
      const l1 = wrap(head, W * 0.7);
      ctx.font = `400 ${fs2}px "Work Sans", sans-serif`;
      const l2 = rest.length ? wrap(rest.join('\n'), W * 0.7) : [];
      ctx.font = `600 ${fs1}px "${font}", sans-serif`;
      const w1 = Math.max(...l1.map(l => ctx.measureText(l).width)) + padX * 2;
      ctx.font = `400 ${fs2}px "Work Sans", sans-serif`;
      const w2 = l2.length ? Math.max(...l2.map(l => ctx.measureText(l).width)) + padX * 2 : 0;
      const h1 = l1.length * fs1 * 1.2 + padX * 0.9, h2 = l2.length ? l2.length * fs2 * 1.35 + padX * 0.8 : 0;
      const yb = tx.pos === 'top' ? H * 0.08 + h1 + h2 : tx.pos === 'middle' ? (H + h1 + h2) / 2 : H * 0.9;
      const y1 = yb - h2 - h1;
      ctx.fillStyle = tx.accent || P.accent; rrect(x0, y1, w1, h1, 3 * u);
      ctx.fillStyle = tx.color || '#fff'; ctx.font = `600 ${fs1}px "${font}", sans-serif`;
      l1.forEach((l, i) => ctx.fillText(l, x0 + padX, y1 + padX * 0.45 + fs1 * 1.2 * (i + 0.5)));
      if (l2.length) {
        ctx.fillStyle = 'rgba(20,16,17,.82)'; rrect(x0, yb - h2, w2, h2, 3 * u);
        ctx.fillStyle = '#fff'; ctx.font = `400 ${fs2}px "Work Sans", sans-serif`;
        l2.forEach((l, i) => ctx.fillText(l, x0 + padX, yb - h2 + padX * 0.4 + fs2 * 1.35 * (i + 0.5)));
      }
    } else if (tx.style === 'caption') {
      const fs = 32 * u * tx.size, pad = 14 * u * tx.size;
      ctx.font = `500 ${fs}px "${font}", sans-serif`; ctx.textAlign = 'center';
      const lines = wrap(raw, W * 0.82), lh = fs * 1.3;
      const yc = (tx.pos === 'middle' ? H / 2 : tx.pos === 'top' ? H * 0.12 + lines.length * lh / 2 : H * 0.9 - lines.length * lh / 2);
      lines.forEach((l, i) => {
        const y = yc + (i - (lines.length - 1) / 2) * lh, w = ctx.measureText(l).width + pad * 2;
        ctx.fillStyle = 'rgba(0,0,0,.62)'; rrect(W / 2 - w / 2, y - lh / 2, w, lh, 4 * u);
        ctx.fillStyle = tx.color || '#fff'; ctx.fillText(l, W / 2, y + fs * 0.04);
      });
    } else {
      const fs = 76 * u * tx.size;
      ctx.font = `${font === 'Playfair Display' ? '600' : '700'} ${fs}px "${font}", sans-serif`; ctx.textAlign = 'center';
      const lines = wrap(raw, W * 0.84), lh = fs * 1.08, rise = (1 - a) * 16 * u;
      const yc = H * posY + rise;
      ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 14 * u; ctx.shadowOffsetY = 2 * u;
      ctx.fillStyle = tx.color || '#fff';
      lines.forEach((l, i) => ctx.fillText(l, W / 2, yc + (i - (lines.length - 1) / 2) * lh));
      if (tx.bar) {
        ctx.shadowColor = 'transparent'; ctx.fillStyle = tx.accent || P.accent;
        const bw = 90 * u * tx.size * a; rrect(W / 2 - bw / 2, yc + lines.length * lh / 2 + 10 * u, bw, 6 * u * tx.size, 3 * u);
      }
    }
    ctx.restore();
  }
  function drawWatermark() {
    const m = P.wm.mediaId && media.get(P.wm.mediaId);
    if (!m || !m.img || !m.img.naturalWidth) return;
    const W = cv.width, H = cv.height, w = W * P.wm.size / 100, h = w * m.img.naturalHeight / m.img.naturalWidth, pad = Math.min(W, H) * 0.04;
    const x = P.wm.pos[1] === 'l' ? pad : W - pad - w, y = P.wm.pos[0] === 't' ? pad : H - pad - h;
    ctx.save(); ctx.globalAlpha = P.wm.opacity / 100; ctx.drawImage(m.img, x, y, w, h); ctx.restore();
  }
  function draw(t) {
    const W = cv.width, H = cv.height;
    ctx.globalAlpha = 1; ctx.fillStyle = P.bg; ctx.fillRect(0, 0, W, H);
    for (const it of L) { if (t >= it.start && t < it.end) { const a = clipAlpha(it, t); if (a > 0) drawClip(it, t, a); } }
    P.texts.forEach(tx => { if (t >= tx.start && t < tx.start + tx.dur) drawText(tx, t); });
    drawWatermark();
    $('#emptyMsg').hidden = !!(P.clips.length || P.texts.length);
  }
  let drawQueued = false;
  function requestDraw() {
    if (drawQueued || playing) return;
    drawQueued = true;
    requestAnimationFrame(() => { drawQueued = false; if (!playing) draw(curT); });
  }

  // ---------- playback ----------
  const stash = document.createElement('div');
  stash.setAttribute('aria-hidden', 'true');
  stash.style.cssText = 'position:fixed;left:-20px;top:0;width:1px;height:1px;overflow:hidden;opacity:0;pointer-events:none';
  document.body.appendChild(stash);
  /** clip/audio id -> { el, mid, g } */
  const els = new Map();
  let ac = null, master = null, monitor = null;
  function ensureAC() {
    if (ac) { if (ac.state === 'suspended') ac.resume(); return; }
    const Ctx = window.AudioContext || window.webkitAudioContext;
    if (!Ctx) return;
    ac = new Ctx(); master = ac.createGain(); monitor = ac.createGain();
    master.connect(monitor); monitor.connect(ac.destination);
    els.forEach(connect);
  }
  function connect(e) {
    if (!ac || e.g) return;
    try { const s = ac.createMediaElementSource(e.el); e.g = ac.createGain(); s.connect(e.g); e.g.connect(master); } catch (err) { /* already connected */ }
  }
  function getEl(id, mid) {
    let e = els.get(id);
    if (e && e.mid === mid) return e;
    if (e) dropEl(id);
    const m = media.get(mid);
    const el = document.createElement(m.kind === 'audio' ? 'audio' : 'video');
    el.preload = 'auto'; el.playsInline = true; el.src = m.url;
    el.addEventListener('seeked', requestDraw); el.addEventListener('loadeddata', requestDraw);
    stash.appendChild(el);
    e = { el, mid, g: null }; els.set(id, e); connect(e);
    return e;
  }
  function dropEl(id) {
    const e = els.get(id); if (!e) return;
    e.el.pause(); e.el.removeAttribute('src'); e.el.load(); e.el.remove();
    if (e.g) try { e.g.disconnect(); } catch (err) { /* ignore */ }
    els.delete(id);
  }
  function setGain(e, v) {
    if (e.g) e.g.gain.setTargetAtTime(v, ac.currentTime, 0.015);
    else e.el.volume = clamp(v, 0, 1);
  }
  /** Bring every media element in line with time t. */
  function syncOne(e, active, srcT, playing_, gain) {
    const el = e.el;
    // in the last few frames of the file: hold the final frame rather than restart or re-seek
    if (active && playing_ && isFinite(el.duration) && srcT >= el.duration - 0.08) { setGain(e, gain); return; }
    if (active) {
      setGain(e, gain);
      if (playing_) {
        if (el.paused) { if (Math.abs(el.currentTime - srcT) > 0.1 && !el.seeking) el.currentTime = srcT; const p = el.play(); if (p && p.catch) p.catch(() => {}); }
        else if (Math.abs(el.currentTime - srcT) > 0.3 && !el.seeking) el.currentTime = srcT;
      } else {
        if (!el.paused) el.pause();
        if (!el.seeking && Math.abs(el.currentTime - srcT) > 0.5 / P.fps) el.currentTime = srcT;
      }
    } else if (!el.paused) el.pause();
  }
  const waiting = (el, srcT) => (el.seeking || el.readyState < 3) && !el.ended && !(isFinite(el.duration) && srcT >= el.duration - 0.08);
  function sync(t, play) {
    let stalled = false;
    for (const it of L) {
      if (media.get(it.c.mediaId).kind !== 'video') continue;
      const e = getEl(it.c.id, it.c.mediaId), active = t >= it.start && t < it.end;
      syncOne(e, active, it.c.in + (t - it.start), play, clipGain(it, t));
      if (active && play && waiting(e.el, it.c.in + (t - it.start))) stalled = true;
      if (!active && play && it.start > t && it.start - t < 1.5 && e.el.paused && !e.el.seeking && Math.abs(e.el.currentTime - it.c.in) > 0.1) e.el.currentTime = it.c.in; // pre-roll
    }
    for (const a of P.audio) {
      const e = getEl(a.id, a.mediaId), d = a.out - a.in, local = t - a.start, active = local >= 0 && local < d;
      let g = a.vol;
      if (a.fi > 0 && local < a.fi) g *= local / a.fi;
      if (a.fo > 0 && d - local < a.fo) g *= (d - local) / a.fo;
      syncOne(e, active, a.in + local, play, clamp(g, 0, 2));
      if (active && play && waiting(e.el, a.in + local)) stalled = true;
    }
    return stalled;
  }

  let curT = 0, playing = false, lastNow = 0, exporting = null, stallFor = 0;
  function tick(now) {
    if (!playing) return;
    const dt = Math.min(0.25, (now - lastNow) / 1000); lastNow = now;
    const end = total();
    // wait for media that is still buffering, but never freeze for more than 2 s
    const stalled = sync(curT, true) && (stallFor += dt) < 2;
    if (stalled) sync(curT, false); else { curT += dt; stallFor = 0; }
    if (curT >= end) {
      if (exporting) { curT = end; draw(Math.max(0, end - 0.001)); pause(); exporting.finish(); return; }
      if ($('#loopChk').checked && end > 0) { curT = 0; sync(0, false); }
      else { curT = end; pause(); return; }
    }
    draw(curT); updateTimeUI(true);
    if (exporting) exporting.progress(curT / end);
    requestAnimationFrame(tick);
  }
  function play() {
    if (playing || !total()) return;
    ensureAC();
    if (curT >= total() - 0.02) curT = 0;
    playing = true; lastNow = performance.now(); $('#playBtn').textContent = '❚❚'; $('#playBtn').setAttribute('aria-label', 'Pause');
    requestAnimationFrame(tick);
  }
  function pause() {
    playing = false; sync(curT, false);
    $('#playBtn').textContent = '▶'; $('#playBtn').setAttribute('aria-label', 'Play');
    draw(curT); updateTimeUI();
  }
  function seek(t) {
    curT = clamp(t, 0, total());
    if (!playing) { sync(curT, false); requestDraw(); }
    updateTimeUI();
  }

  // ---------- timeline ----------
  const scroll = $('#tlScroll'), inner = $('#tlInner');
  let pps = 60;
  const xToT = x => (x - inner.getBoundingClientRect().left) / pps;
  function updateTimeUI(follow) {
    $('#timeLbl').textContent = `${fmt(curT)} / ${fmt(total())}`;
    const x = curT * pps;
    $('#playhead').style.left = x + 'px';
    if (follow) {
      if (x > scroll.scrollLeft + scroll.clientWidth - 40) scroll.scrollLeft = x - 60;
      else if (x < scroll.scrollLeft) scroll.scrollLeft = Math.max(0, x - 60);
    }
  }
  function renderRuler(width) {
    const steps = [0.1, 0.25, 0.5, 1, 2, 5, 10, 15, 30, 60, 120, 300, 600];
    const major = steps.find(s => s * pps >= 70) || 600;
    const minor = major * pps / 5 >= 8 ? major / 5 : major / 2;
    let h = '';
    for (let i = 0, t = 0; t * pps <= width; i++, t = i * minor) {
      const isMaj = Math.abs(t / major - Math.round(t / major)) < 1e-6;
      h += `<i class="vs-tick${isMaj ? ' maj' : ''}" style="left:${t * pps}px">${isMaj ? `<span>${fmt(t, true)}</span>` : ''}</i>`;
    }
    $('#ruler').innerHTML = h;
  }
  function clipHTML(kind, id, left, width, label, extra, style) {
    const on = sel && sel.id === id;
    return `<div class="vs-clip vs-clip-${kind}${on ? ' sel' : ''}" data-id="${id}" data-kind="${kind}" style="left:${left}px;width:${Math.max(4, width)}px;${style || ''}" title="${esc(label)}">` +
      `${extra || ''}<span class="vs-clip-l">${esc(label)}</span><span class="vs-clip-d">${fmt(width / pps, true)}</span>` +
      `<span class="vs-h vs-h-l" data-h="l"></span><span class="vs-h vs-h-r" data-h="r"></span></div>`;
  }
  function renderTimeline() {
    const width = Math.max(scroll.clientWidth, (total() + 8) * pps);
    inner.style.width = width + 'px';
    renderRuler(width);
    $('#trackVideo').innerHTML = L.map(it => {
      const m = media.get(it.c.mediaId), w = (it.end - it.start) * pps;
      const thumb = m.thumb || (m.lib ? m.url : '');
      const tin = it.x > 0 ? `<i class="vs-xf" style="width:${it.x * pps}px"></i>` : it.c.tin.type === 'black' ? `<i class="vs-xf black" style="width:${Math.min(it.c.tin.dur, it.end - it.start) * pps}px"></i>` : '';
      const fo = it.c.fo > 0 ? `<i class="vs-fo" style="width:${Math.min(it.c.fo, it.end - it.start) * pps}px"></i>` : '';
      return clipHTML('v', it.c.id, it.start * pps, w, m.name, tin + fo, thumb ? `background-image:url('${cssUrl(thumb)}')` : '');
    }).join('');
    $('#trackText').innerHTML = P.texts.map(tx => clipHTML('t', tx.id, tx.start * pps, tx.dur * pps, (tx.text || 'Text').split('\n')[0])).join('');
    $('#trackAudio').innerHTML = P.audio.map(a => clipHTML('a', a.id, a.start * pps, (a.out - a.in) * pps, media.get(a.mediaId).name, '<canvas></canvas>')).join('');
    $$('#trackAudio .vs-clip').forEach(el => drawWave(el, P.audio.find(a => a.id === el.dataset.id)));
    updateTimeUI();
  }
  function drawWave(el, a) {
    const m = media.get(a.mediaId), c = $('canvas', el);
    if (!m.peaks || !c) return;
    const w = Math.min(4000, Math.max(4, Math.round(el.offsetWidth))), h = 44;
    c.width = w; c.height = h;
    const x = c.getContext('2d'); x.fillStyle = 'rgba(255,255,255,.75)';
    const span = a.out - a.in;
    for (let px = 0; px < w; px += 2) {
      const i = Math.floor((a.in + px / w * span) * m.rate), v = m.peaks[i] || 0;
      const bh = Math.max(1, v * (h - 6));
      x.fillRect(px, (h - bh) / 2 + 4, 1.5, bh);
    }
  }

  function after(opts) {
    normalize(); layout();
    const ids = new Set(P.clips.map(c => c.id).concat(P.audio.map(a => a.id)));
    Array.from(els.keys()).forEach(id => { if (!ids.has(id)) dropEl(id); });
    if (curT > total()) curT = total();
    renderTimeline();
    if (!opts || !opts.keepInspector) renderInspector();
    if (!playing) { sync(curT, false); requestDraw(); }
    $('#projName').value = P.name;
    save();
  }

  // selection
  let sel = null; // { kind: v|t|a, id }
  function findSel() {
    if (!sel) return null;
    const list = sel.kind === 'v' ? P.clips : sel.kind === 't' ? P.texts : P.audio;
    return list.find(x => x.id === sel.id) || null;
  }
  function select(kind, id) {
    sel = kind ? { kind, id } : null;
    $$('.vs-clip').forEach(el => el.classList.toggle('sel', !!sel && el.dataset.id === sel.id));
    renderInspector();
  }

  // snapping
  function snapPoints(exceptId) {
    const pts = [0, curT];
    L.forEach(it => pts.push(it.start, it.end));
    P.texts.forEach(t => { if (t.id !== exceptId) pts.push(t.start, t.start + t.dur); });
    P.audio.forEach(a => { if (a.id !== exceptId) pts.push(a.start, a.start + a.out - a.in); });
    return pts;
  }
  function snapT(t, pts) {
    if (!$('#snapChk').checked) return t;
    let best = t, bd = 8 / pps;
    pts.forEach(p => { const d = Math.abs(p - t); if (d < bd) { bd = d; best = p; } });
    return best;
  }
  function videoInsertIndex(t, skipId) {
    let i = 0;
    L.forEach(it => { if (it.c.id !== skipId && (it.start + it.end) / 2 < t) i++; });
    return i;
  }
  function showDropMark(track, idx, skipId) {
    let mark = $('.vs-drop-mark', track);
    if (idx == null) { if (mark) mark.remove(); return; }
    if (!mark) { mark = document.createElement('i'); mark.className = 'vs-drop-mark'; track.appendChild(mark); }
    const others = L.filter(it => it.c.id !== skipId);
    mark.style.left = (idx >= others.length ? (others.length ? others[others.length - 1].end : 0) : others[idx].start) * pps + 'px';
  }

  // pointer interactions on the timeline
  let drag = null;
  inner.addEventListener('pointerdown', e => {
    if (e.button !== 0 || exporting) return;
    const clipEl = e.target.closest('.vs-clip');
    if (!clipEl) {
      if (e.target.closest('.vs-track')) select(null);
      drag = { mode: 'scrub' }; seek(xToT(e.clientX)); e.preventDefault(); return;
    }
    const kind = clipEl.dataset.kind, id = clipEl.dataset.id, h = e.target.dataset.h;
    const list = kind === 'v' ? P.clips : kind === 't' ? P.texts : P.audio;
    const item = list.find(x => x.id === id);
    if (!sel || sel.id !== id) select(kind, id);
    drag = { mode: h ? 'trim' + h : 'move', kind, id, item, orig: JSON.parse(JSON.stringify(item)), x0: e.clientX, before: snap(), moved: false, pts: snapPoints(id) };
    e.preventDefault();
  });
  window.addEventListener('pointermove', e => {
    if (!drag) return;
    if (drag.mode === 'scrub') { seek(xToT(e.clientX)); return; }
    const dx = e.clientX - drag.x0;
    if (!drag.moved && Math.abs(dx) < 3) return;
    drag.moved = true;
    const dt = dx / pps, o = drag.orig, it = drag.item, k = drag.kind;
    if (k === 'v' && drag.mode === 'move') {
      const el = $(`.vs-clip[data-id="${drag.id}"]`, $('#trackVideo'));
      if (el) { el.classList.add('drag'); el.style.transform = `translateX(${dx}px)`; }
      const lit = L.find(x => x.c.id === drag.id);
      drag.idx = videoInsertIndex((lit.start + lit.end) / 2 + dt, drag.id);
      showDropMark($('#trackVideo'), drag.idx, drag.id);
      return;
    }
    const m = it.mediaId ? media.get(it.mediaId) : null;
    if (k === 'v') {
      if (m.kind === 'video') {
        if (drag.mode === 'triml') it.in = clamp(o.in + dt, 0, o.out - MIN);
        else it.out = clamp(o.out + dt, o.in + MIN, m.dur);
      } else it.dur = clamp(drag.mode === 'triml' ? o.dur - dt : o.dur + dt, MIN, 3600);
    } else if (k === 't') {
      if (drag.mode === 'move') {
        let s = Math.max(0, o.start + dt);
        const s1 = snapT(s, drag.pts), s2 = snapT(s + o.dur, drag.pts) - o.dur;
        it.start = Math.max(0, Math.abs(s1 - s) <= Math.abs(s2 - s) ? s1 : s2);
      } else if (drag.mode === 'triml') {
        const s = clamp(snapT(o.start + dt, drag.pts), 0, o.start + o.dur - MIN); it.dur = o.start + o.dur - s; it.start = s;
      } else it.dur = Math.max(MIN, snapT(o.start + o.dur + dt, drag.pts) - o.start);
    } else {
      const d = o.out - o.in;
      if (drag.mode === 'move') {
        let s = Math.max(0, o.start + dt);
        const s1 = snapT(s, drag.pts), s2 = snapT(s + d, drag.pts) - d;
        it.start = Math.max(0, Math.abs(s1 - s) <= Math.abs(s2 - s) ? s1 : s2);
      } else if (drag.mode === 'triml') {
        const s = clamp(snapT(o.start + dt, drag.pts), Math.max(0, o.start - o.in), o.start + d - MIN);
        it.in = o.in + (s - o.start); it.start = s;
      } else it.out = clamp(o.in + snapT(o.start + d + dt, drag.pts) - o.start, o.in + MIN, m.dur);
    }
    layout(); renderTimeline();
    if (drag.mode === 'trimr' && k === 'v') { const lit = L.find(x => x.c.id === drag.id); seekPreview(lit.end - 0.001); }
    else if (drag.mode === 'triml' && k === 'v') { const lit = L.find(x => x.c.id === drag.id); seekPreview(lit.start + lit.x); }
    else requestDraw();
  });
  function seekPreview(t) { curT = clamp(t, 0, total()); sync(curT, false); requestDraw(); updateTimeUI(); }
  window.addEventListener('pointerup', () => {
    if (!drag) return;
    const d = drag; drag = null;
    if (d.mode === 'scrub' || !d.moved) return;
    if (d.kind === 'v' && d.mode === 'move') {
      showDropMark($('#trackVideo'), null);
      const from = P.clips.findIndex(c => c.id === d.id);
      const [c] = P.clips.splice(from, 1);
      P.clips.splice(d.idx == null ? from : d.idx, 0, c);
    }
    if (snap() !== d.before) pushUndo(d.before);
    after();
  });
  window.addEventListener('pointercancel', () => { if (drag) { P = JSON.parse(drag.before); drag = null; after(); } });

  // drop media from the bin onto the timeline
  function trackFor(el) { const tr = el && el.closest('.vs-track'); return tr ? tr.dataset.track : null; }
  inner.addEventListener('dragover', e => {
    if (!dragMedia) return;
    e.preventDefault(); e.dataTransfer.dropEffect = 'copy';
    const m = media.get(dragMedia);
    const tv = $('#trackVideo'), ta = $('#trackAudio');
    tv.classList.toggle('drop', m.kind !== 'audio'); ta.classList.toggle('drop', m.kind === 'audio');
    if (m.kind !== 'audio') showDropMark(tv, videoInsertIndex(xToT(e.clientX)));
  });
  inner.addEventListener('dragleave', e => { if (!inner.contains(e.relatedTarget)) clearDropUI(); });
  inner.addEventListener('drop', e => {
    if (!dragMedia) return;
    e.preventDefault();
    const id = dragMedia, t = xToT(e.clientX);
    clearDropUI(); dragMedia = null;
    addMedia(id, { t, track: trackFor(e.target) });
  });
  function clearDropUI() { $$('.vs-track.drop').forEach(x => x.classList.remove('drop')); showDropMark($('#trackVideo'), null); }

  // ---------- editing commands ----------
  function addMedia(id, at) {
    const m = media.get(id); if (!m) return;
    change(() => {
      if (m.kind === 'audio') {
        const start = at && at.t != null ? Math.max(0, at.t) : P.audio.reduce((e, a) => Math.max(e, a.start + a.out - a.in), 0);
        const a = { id: uid(), mediaId: id, start, in: 0, out: m.dur, vol: 0.8, fi: 0, fo: 1.5 };
        P.audio.push(a); sel = { kind: 'a', id: a.id };
      } else {
        if (!P.clips.length && !P.texts.length && m.w && m.h && m.kind === 'video') P.aspect = m.h > m.w * 1.2 ? '9:16' : Math.abs(m.h - m.w) < m.w * 0.1 ? '1:1' : '16:9';
        const c = { id: uid(), mediaId: id, vol: 1, fit: m.png ? 'contain' : 'cover', tin: { type: P.clips.length ? 'cross' : 'none', dur: 0.6 }, fo: 0 };
        if (m.kind === 'video') { c.in = 0; c.out = m.dur; } else { c.dur = IMG_DUR; c.kb = !m.png; }
        if (m.kind === 'video' && m.h > m.w * 1.2 && P.aspect === '16:9') c.fit = 'blur';
        const idx = at && at.t != null ? videoInsertIndex(at.t) : P.clips.length;
        P.clips.splice(idx, 0, c); sel = { kind: 'v', id: c.id };
      }
    });
    setCanvasSize();
  }
  function addText() {
    const t = { id: uid(), text: P.texts.length ? 'Your caption' : (P.name && P.name !== 'Untitled video' ? P.name : 'Your title'), start: r2(curT), dur: TXT_DUR, style: 'title', pos: 'middle', font: 'Oswald', size: 1, color: '#FFFFFF', accent: P.accent, upper: true, bar: true };
    change(() => { P.texts.push(t); sel = { kind: 't', id: t.id }; });
    const ta = $('#inspector textarea'); if (ta) { ta.focus(); ta.select(); }
  }
  function splitAt() {
    const t = curT;
    let item = findSel();
    if (sel && sel.kind === 't' && item && t > item.start + MIN && t < item.start + item.dur - MIN) {
      change(() => { const b = Object.assign({}, item, { id: uid(), start: t, dur: item.start + item.dur - t }); item.dur = t - item.start; P.texts.push(b); sel = { kind: 't', id: b.id }; });
      return;
    }
    if (sel && sel.kind === 'a' && item) {
      const local = t - item.start;
      if (local > MIN && local < item.out - item.in - MIN) {
        change(() => { const b = Object.assign({}, item, { id: uid(), start: t, in: item.in + local, fi: 0 }); item.out = item.in + local; item.fo = 0; P.audio.splice(P.audio.indexOf(item) + 1, 0, b); sel = { kind: 'a', id: b.id }; });
      }
      return;
    }
    let it = sel && sel.kind === 'v' ? L.find(x => x.c.id === sel.id && t >= x.start && t < x.end) : null;
    if (!it) it = L.slice().reverse().find(x => t >= x.start && t < x.end);
    if (!it) { toast('Move the playhead over a clip to split it.'); return; }
    const local = t - it.start, d = it.end - it.start;
    if (local < MIN || local > d - MIN) { toast('Too close to the edge of the clip to split.'); return; }
    change(() => {
      const c = it.c, b = JSON.parse(JSON.stringify(c)); b.id = uid(); b.tin = { type: 'none', dur: c.tin.dur };
      if (media.get(c.mediaId).kind === 'video') { b.in = c.in + local; c.out = c.in + local; } else { b.dur = d - local; c.dur = local; }
      c.fo = 0;
      P.clips.splice(P.clips.indexOf(c) + 1, 0, b); sel = { kind: 'v', id: b.id };
    });
  }
  function duplicate() {
    const item = findSel(); if (!item) return;
    change(() => {
      const b = JSON.parse(JSON.stringify(item)); b.id = uid();
      if (sel.kind === 'v') P.clips.splice(P.clips.indexOf(item) + 1, 0, b);
      else if (sel.kind === 't') { b.start = item.start + item.dur; P.texts.push(b); }
      else { b.start = item.start + item.out - item.in; P.audio.push(b); }
      sel = { kind: sel.kind, id: b.id };
    });
  }
  function removeSel() {
    const item = findSel(); if (!item) return;
    change(() => {
      const list = sel.kind === 'v' ? P.clips : sel.kind === 't' ? P.texts : P.audio;
      list.splice(list.indexOf(item), 1); sel = null;
    });
  }

  // ---------- inspector ----------
  const getPath = (o, p) => p.split('.').reduce((a, k) => a == null ? a : a[k], o);
  function setPath(o, p, v) { const ks = p.split('.'), last = ks.pop(); const t = ks.reduce((a, k) => (a[k] = a[k] || {}), o); t[last] = v; }
  const F = {
    num: (lbl, path, o, step, min, max) => `<div class="f"><label>${lbl}</label><input type="number" data-b="${path}" data-t="num" step="${step || 0.1}"${min != null ? ` min="${min}"` : ''}${max != null ? ` max="${max}"` : ''} value="${r2(getPath(o, path))}"></div>`,
    range: (lbl, path, o, min, max, step, unit) => { const v = getPath(o, path); return `<div class="f"><div class="lbl-row"><label class="lbl">${lbl}</label><span class="val" data-v="${path}">${fmtVal(v, unit)}</span></div><input type="range" data-b="${path}" data-t="num" data-u="${unit || ''}" min="${min}" max="${max}" step="${step}" value="${v}"></div>`; },
    select: (lbl, path, o, opts) => `<div class="f"><label>${lbl}</label><select data-b="${path}">${opts.map(([v, l]) => `<option value="${esc(v)}"${String(getPath(o, path)) === String(v) ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></div>`,
    seg: (lbl, path, o, opts) => `<div class="f"><span class="lbl">${lbl}</span><div class="vs-seg">${opts.map(([v, l]) => `<button type="button" data-seg="${path}" data-val="${esc(v)}" aria-pressed="${String(getPath(o, path)) === String(v)}">${esc(l)}</button>`).join('')}</div></div>`,
    color: (lbl, path, o) => `<div class="f"><label>${lbl}</label><div class="color-in"><input type="color" data-b="${path}" value="${esc(getPath(o, path))}"><input type="text" data-b="${path}" value="${esc(getPath(o, path))}" maxlength="7" spellcheck="false"></div></div>`,
    check: (lbl, path, o) => `<label><input type="checkbox" data-b="${path}" data-t="bool"${getPath(o, path) ? ' checked' : ''}> ${lbl}</label>`
  };
  function fmtVal(v, unit) { return unit === 'pct' ? Math.round(v * 100) + '%' : unit === '%' ? Math.round(v) + '%' : unit === 's' ? (+v).toFixed(1) + ' s' : unit === 'x' ? (+v).toFixed(2) + '×' : v; }
  const ACTS = `<div class="acts"><button class="btn btn-small" type="button" data-act="split">Split at playhead</button><button class="btn btn-small" type="button" data-act="dup">Duplicate</button><button class="btn btn-small btn-ghost" type="button" data-act="del">Delete</button></div>`;
  const TIN = [['none', 'Cut'], ['cross', 'Crossfade'], ['black', 'Fade in']];
  const FITS = [['cover', 'Fill'], ['contain', 'Fit'], ['blur', 'Fit + blur']];

  function renderInspector() {
    const box = $('#inspector'), o = findSel();
    let h = '';
    if (o && sel.kind === 'v') {
      const m = media.get(o.mediaId), it = L.find(x => x.c.id === o.id);
      h = `<h3>${m.kind === 'video' ? 'Video clip' : 'Photo'}</h3><p class="sub">${esc(m.name)} · starts ${fmt(it.start)} · ${fmt(it.end - it.start, true)}</p>`;
      if (m.kind === 'video') h += `<div class="f-row">${F.num('Trim start (s)', 'in', o, 0.1, 0, m.dur)}${F.num('Trim end (s)', 'out', o, 0.1, 0, m.dur)}</div>` + F.range('Volume', 'vol', o, 0, 2, 0.05, 'pct');
      else h += F.num('Duration (s)', 'dur', o, 0.5, MIN) + `<div class="checks">${F.check('Slow zoom (Ken Burns)', 'kb', o)}</div>`;
      h += F.seg('Framing', 'fit', o, FITS);
      h += '<hr>' + F.seg(P.clips.indexOf(o) ? 'Transition in' : 'Opening', 'tin.type', o, P.clips.indexOf(o) ? TIN : TIN.filter(x => x[0] !== 'cross'));
      if (o.tin.type !== 'none') h += F.range('Transition length', 'tin.dur', o, 0.1, 3, 0.1, 's');
      h += F.range('Fade to black at end', 'fo', o, 0, 3, 0.1, 's');
      h += ACTS;
    } else if (o && sel.kind === 't') {
      h = `<h3>Text</h3><p class="sub">${fmt(o.start)} → ${fmt(o.start + o.dur)}</p>`;
      h += `<div class="f"><label>Text</label><textarea data-b="text" rows="3">${esc(o.text)}</textarea></div>`;
      h += F.seg('Style', 'style', o, [['title', 'Title'], ['lower', 'Lower third'], ['caption', 'Caption']]);
      if (o.style === 'lower') h += '<p class="hint">First line is the name; further lines appear in the panel below it.</p>';
      h += F.seg('Position', 'pos', o, [['top', 'Top'], ['middle', 'Middle'], ['bottom', 'Bottom']]);
      h += `<div class="f-row">${F.select('Font', 'font', o, [['Oswald', 'Oswald'], ['Work Sans', 'Work Sans'], ['Josefin Sans', 'Josefin Sans'], ['Playfair Display', 'Playfair']])}${F.range('Size', 'size', o, 0.4, 2.5, 0.05, 'pct')}</div>`;
      h += `<div class="f-row">${F.color('Text colour', 'color', o)}${o.style === 'caption' ? '' : F.color(o.style === 'lower' ? 'Name panel' : 'Accent bar', 'accent', o)}</div>`;
      h += `<div class="checks">${F.check('Capitals', 'upper', o)}${o.style === 'title' ? F.check('Accent bar', 'bar', o) : ''}</div>`;
      h += `<div class="f-row">${F.num('Start (s)', 'start', o, 0.1, 0)}${F.num('Duration (s)', 'dur', o, 0.1, MIN)}</div>`;
      h += ACTS;
    } else if (o && sel.kind === 'a') {
      const m = media.get(o.mediaId);
      h = `<h3>Music</h3><p class="sub">${esc(m.name)} · ${fmt(m.dur, true)} long</p>`;
      h += F.range('Volume', 'vol', o, 0, 2, 0.05, 'pct');
      h += `<div class="f-row">${F.range('Fade in', 'fi', o, 0, 6, 0.1, 's')}${F.range('Fade out', 'fo', o, 0, 6, 0.1, 's')}</div>`;
      h += `<div class="f-row">${F.num('Start (s)', 'start', o, 0.1, 0)}${F.num('Trim start (s)', 'in', o, 0.1, 0)}</div>${F.num('Trim end (s)', 'out', o, 0.1, 0, m.dur)}`;
      h += `<div class="acts"><button class="btn btn-small" type="button" data-act="fitmusic">Fit to video length</button></div>` + ACTS;
    } else {
      const imgs = Array.from(media.values()).filter(m => m.kind === 'image');
      h = `<h3>Project</h3><p class="sub">${P.clips.length} clip${P.clips.length === 1 ? '' : 's'} · ${P.texts.length} text · ${fmt(total())}</p>`;
      h += F.seg('Shape', 'aspect', P, [['16:9', '16:9'], ['9:16', '9:16'], ['1:1', '1:1'], ['4:5', '4:5']]);
      h += `<div class="f-row">${F.select('Resolution', 'res', P, [[720, '720p'], [1080, '1080p']])}${F.select('Frame rate', 'fps', P, [[24, '24 fps'], [25, '25 fps'], [30, '30 fps']])}</div>`;
      h += `<div class="f-row">${F.color('Background', 'bg', P)}${F.color('Accent', 'accent', P)}</div>`;
      h += `<hr><h3>Partner brand</h3><div class="f"><label for="partnerSel">Use a B2B Studio project</label><select id="partnerSel"><option value="">Choose a partner…</option>${partners().map((p, i) => `<option value="${i}">${esc(p.partner)}</option>`).join('')}</select><p class="hint">Takes the partner's brand colour, and adds their logo as a watermark when one is uploaded.</p></div>`;
      h += `<hr><h3>Logo watermark</h3>` + F.select('Image', 'wm.mediaId', P, [['', 'None']].concat(imgs.map(m => [m.id, m.name])));
      if (P.wm.mediaId) h += F.seg('Corner', 'wm.pos', P, [['tl', '↖'], ['tr', '↗'], ['bl', '↙'], ['br', '↘']]) + `<div class="f-row">${F.range('Size', 'wm.size', P, 4, 40, 1, '%')}${F.range('Opacity', 'wm.opacity', P, 10, 100, 1, '%')}</div>`;
      h += `<p class="hint" style="margin-top:16px">Select a clip on the timeline to edit it.</p>`;
    }
    box.innerHTML = h;
  }
  let pendingSnap = null;
  function bindInspector() {
    const box = $('#inspector');
    const target = () => findSel() || P;
    function apply(el) {
      const path = el.dataset.b, o = target();
      let v = el.value;
      if (el.dataset.t === 'num' || /^(res|fps)$/.test(path)) v = parseFloat(v);
      if (el.dataset.t === 'bool') v = el.checked;
      if (el.type === 'text' && el.closest('.color-in')) { if (!/^#[0-9a-f]{6}$/i.test(v)) return; v = v.toUpperCase(); }
      if (el.dataset.t === 'num' && isNaN(v)) return;
      if (!pendingSnap) pendingSnap = snap();
      setPath(o, path, v);
      const pair = el.closest('.color-in'); if (pair) $$('input', pair).forEach(x => { if (x !== el) x.value = v; });
      const lbl = $(`[data-v="${path}"]`, box); if (lbl) lbl.textContent = fmtVal(v, el.dataset.u);
      if (/^(res|aspect)$/.test(path)) setCanvasSize();
      if (path === 'font') document.fonts && document.fonts.load(`700 40px "${v}"`).then(requestDraw);
    }
    function commit() {
      if (pendingSnap && pendingSnap !== snap()) pushUndo(pendingSnap);
      pendingSnap = null;
    }
    box.addEventListener('input', e => {
      if (!e.target.dataset.b) return;
      apply(e.target);
      const live = e.target.type === 'range' || e.target.tagName === 'TEXTAREA' || e.target.type === 'color';
      if (live) { normalize(); layout(); renderTimeline(); if (!playing) sync(curT, false); requestDraw(); }
    });
    box.addEventListener('change', e => {
      if (e.target.id === 'partnerSel') { usePartner(partners()[+e.target.value]); return; }
      if (!e.target.dataset.b) return;
      apply(e.target); commit();
      const keep = e.target.tagName === 'TEXTAREA' || e.target.type === 'range';
      after({ keepInspector: keep });
    });
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-seg]');
      if (b) {
        change(() => {
          setPath(target(), b.dataset.seg, b.dataset.val);
          if (b.dataset.seg === 'style') target().pos = b.dataset.val === 'title' ? 'middle' : 'bottom';
        });
        if (b.dataset.seg === 'aspect') setCanvasSize();
        return;
      }
      const a = e.target.closest('[data-act]');
      if (!a) return;
      ({ split: splitAt, dup: duplicate, del: removeSel, fitmusic: fitMusic })[a.dataset.act]();
    });
  }
  function fitMusic() {
    const a = findSel(); if (!a) return;
    const end = L.length ? L[L.length - 1].end : total();
    change(() => { a.start = 0; a.out = Math.min(media.get(a.mediaId).dur, a.in + end); a.fo = Math.max(a.fo, 2); });
  }

  // partner brands from the B2B Studio
  function partners() {
    let list = [];
    try { const s = JSON.parse(localStorage.getItem(STUDIO_KEY) || 'null'); if (s && Array.isArray(s.projects)) list = s.projects; } catch (e) { /* none */ }
    if (!list.length && TB.sampleProjects) list = TB.sampleProjects();
    return list.filter(p => p && p.brand);
  }
  async function usePartner(p) {
    if (!p) return;
    const before = snap();
    P.accent = (p.brand.deckAccent || p.brand.primary || P.accent).toUpperCase();
    P.texts.forEach(t => { t.accent = P.accent; });
    if (P.name === 'Untitled video') P.name = `${p.partner} × #TOGETHERBAND`;
    if (p.brand.logo) {
      try {
        const blob = await (await fetch(p.brand.logo)).blob();
        const name = `${p.partner} logo`;
        let id = Array.from(media.values()).find(m => m.name === name && m.kind === 'image');
        id = id ? id.id : await importFile(new File([blob], name, { type: blob.type || 'image/png' }), name);
        if (id) { P.wm.mediaId = id; renderBin(); }
      } catch (e) { /* logo unreadable */ }
    }
    pushUndo(before); after();
    toast(p.brand.logo ? `Using ${p.partner}'s colour and logo.` : `Using ${p.partner}'s colour. Upload their logo in the B2B Studio to add it as a watermark.`);
  }

  // ---------- media bin ----------
  let dragMedia = null;
  function mediaItem(m) {
    const th = m.kind === 'audio' ? '<canvas width="144" height="84"></canvas>' : '';
    const bg = m.kind === 'audio' ? 'background:#1f7a6a' : (m.thumb || m.url) ? `background-image:url('${cssUrl(m.thumb || m.url)}')` : '';
    const sub = m.kind === 'image' ? (m.w ? `${m.w}×${m.h}` : 'Photo') : `${fmt(m.dur, true)}${m.w ? ` · ${m.w}×${m.h}` : ''}`;
    return `<li class="vs-mi" draggable="true" data-mid="${esc(m.id)}" title="${esc(m.name)}"><div class="vs-mi-th" style="${bg}">${th}<span class="vs-mi-k">${m.kind === 'image' ? 'photo' : m.kind}</span></div>` +
      `<div class="vs-mi-t"><b>${esc(m.name)}</b><span>${sub}</span></div>` +
      `<div class="vs-mi-a"><button class="btn btn-small" type="button" data-add aria-label="Add ${esc(m.name)} to timeline" title="Add to timeline">+</button>${m.lib ? '' : `<button class="btn btn-small btn-ghost" type="button" data-rm aria-label="Remove ${esc(m.name)}" title="Remove from project">×</button>`}</div></li>`;
  }
  function renderBin() {
    const mine = Array.from(media.values()).filter(m => !m.lib);
    $('#mediaList').innerHTML = mine.length ? mine.map(mediaItem).join('') : '';
    $('#libList').innerHTML = Array.from(media.values()).filter(m => m.lib).map(mediaItem).join('');
    $$('#mediaList .vs-mi').forEach(li => {
      const m = media.get(li.dataset.mid), c = $('canvas', li);
      if (!c || !m.peaks) return;
      const x = c.getContext('2d'); x.fillStyle = 'rgba(255,255,255,.8)';
      for (let i = 0; i < 72; i++) { const v = m.peaks[Math.floor(i / 72 * m.peaks.length)] || 0, h = Math.max(2, v * 70); x.fillRect(i * 2, 42 - h / 2, 1.2, h); }
    });
  }
  function bindBin() {
    const bin = $('#bin');
    bin.addEventListener('click', e => {
      const li = e.target.closest('.vs-mi'); if (!li) return;
      if (e.target.closest('[data-add]')) addMedia(li.dataset.mid);
      if (e.target.closest('[data-rm]')) removeMedia(li.dataset.mid);
    });
    bin.addEventListener('dblclick', e => { const li = e.target.closest('.vs-mi'); if (li && !e.target.closest('button')) addMedia(li.dataset.mid); });
    bin.addEventListener('dragstart', e => {
      const li = e.target.closest('.vs-mi'); if (!li) return;
      dragMedia = li.dataset.mid; e.dataTransfer.effectAllowed = 'copy'; e.dataTransfer.setData('text/plain', li.title);
    });
    bin.addEventListener('dragend', () => { dragMedia = null; clearDropUI(); });
    $$('.vs-tabs button').forEach(b => b.addEventListener('click', () => switchBin(b.dataset.bin)));
    $('#fileIn').addEventListener('change', e => { importFiles(e.target.files); e.target.value = ''; });
    // files from the desktop, anywhere on the page
    const hasFiles = e => e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    window.addEventListener('dragover', e => { if (hasFiles(e)) { e.preventDefault(); bin.classList.add('over'); } });
    window.addEventListener('dragleave', e => { if (!e.relatedTarget) bin.classList.remove('over'); });
    window.addEventListener('drop', e => { if (hasFiles(e)) { e.preventDefault(); bin.classList.remove('over'); importFiles(e.dataTransfer.files); } });
    window.addEventListener('paste', e => {
      if (e.target.closest && e.target.closest('input, textarea')) return;
      const files = Array.from((e.clipboardData && e.clipboardData.files) || []);
      if (files.length) { e.preventDefault(); importFiles(files); }
    });
    $('#dropZone').addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); $('#fileIn').click(); } });
  }
  function switchBin(k) {
    $$('.vs-tabs button').forEach(b => b.setAttribute('aria-selected', String(b.dataset.bin === k)));
    $('#binMine').hidden = k !== 'mine'; $('#binLibrary').hidden = k !== 'library';
  }
  function removeMedia(id) {
    const m = media.get(id); if (!m) return;
    const used = P.clips.filter(c => c.mediaId === id).length + P.audio.filter(a => a.mediaId === id).length + (P.wm.mediaId === id ? 1 : 0);
    if (used && !confirm(`${m.name} is used ${used} time${used > 1 ? 's' : ''} in this video. Remove it and those clips?`)) return;
    change(() => {
      P.clips = P.clips.filter(c => c.mediaId !== id); P.audio = P.audio.filter(a => a.mediaId !== id);
      if (P.wm.mediaId === id) P.wm.mediaId = '';
      if (sel && !findSel()) sel = null;
      media.delete(id);
    });
    URL.revokeObjectURL(m.url); DB.del(id); renderBin();
  }

  // ---------- export ----------
  /* MediaRecorder writes WebM without a Duration, so players can't show length or seek.
     Insert one into the Segment Info (safe while no SeekHead holds byte offsets). */
  async function fixWebmDuration(blob, ms) {
    try {
      const buf = new Uint8Array(await blob.arrayBuffer());
      const vlen = b => { for (let i = 0; i < 8; i++) if (b & (0x80 >> i)) return i + 1; return 0; };
      const readId = p => { const n = vlen(buf[p]); let v = 0; for (let i = 0; i < n; i++) v = v * 256 + buf[p + i]; return { v, n }; };
      const readSize = p => {
        const n = vlen(buf[p]); let v = buf[p] & (0xFF >> n), unknown = v === (0xFF >> n);
        for (let i = 1; i < n; i++) { v = v * 256 + buf[p + i]; if (buf[p + i] !== 0xFF) unknown = false; }
        return { v, n, unknown };
      };
      let p = 0, id = readId(p), sz;
      if (id.v !== 0x1A45DFA3) return blob;
      sz = readSize(p + id.n); p += id.n + sz.n + sz.v;
      id = readId(p); if (id.v !== 0x18538067) return blob;
      sz = readSize(p + id.n); p += id.n + sz.n;
      while (p < buf.length) {
        id = readId(p); sz = readSize(p + id.n);
        const body = p + id.n + sz.n;
        if (id.v === 0x114D9B74 || id.v === 0x1F43B675 || sz.unknown) return blob;
        if (id.v === 0x1549A966) {
          const end = body + sz.v;
          for (let q = body; q < end;) { const i2 = readId(q), s2 = readSize(q + i2.n); if (i2.v === 0x4489) return blob; q += i2.n + s2.n + s2.v; }
          const dur = new Uint8Array(11); dur.set([0x44, 0x89, 0x88]); new DataView(dur.buffer).setFloat64(3, ms);
          const size = new Uint8Array(8); size[0] = 0x01;
          for (let i = 7, v = sz.v + 11; i >= 1; i--) { size[i] = v & 255; v = Math.floor(v / 256); }
          return new Blob([buf.subarray(0, p + id.n), size, buf.subarray(body, end), dur, buf.subarray(end)], { type: blob.type });
        }
        p = body + sz.v;
      }
    } catch (e) { /* leave the file as recorded */ }
    return blob;
  }
  const FORMATS = [
    ['mp4', 'video/mp4;codecs=avc1.42E01F,mp4a.40.2'], ['mp4', 'video/mp4;codecs=avc1,mp4a.40.2'],
    ['webm', 'video/webm;codecs=vp9,opus'], ['webm', 'video/webm;codecs=vp8,opus'], ['webm', 'video/webm']
  ];
  function supported() {
    if (!window.MediaRecorder || !cv.captureStream) return [];
    const out = {};
    FORMATS.forEach(([ext, mime]) => { if (!out[ext] && MediaRecorder.isTypeSupported(mime)) out[ext] = mime; });
    return Object.entries(out);
  }
  function openModal(title, html) { $('#modalTitle').textContent = title; $('#modalBody').innerHTML = html; $('#modal').hidden = false; }
  function closeModal() {
    if (exporting) { exporting.cancel(); return; }
    $('#modal').hidden = true; const v = $('#modalBody video'); if (v) v.pause();
  }
  function openExport() {
    if (!total()) { toast('Add something to the timeline first.'); return; }
    pause();
    const fm = supported();
    if (!fm.length) { openModal('Export video', '<p>This browser can’t record video. Try the latest Chrome, Edge, Firefox or Safari.</p>'); return; }
    const [w, h] = dims();
    openModal('Export video', `
      <p>Your video is ${fmt(total())} long, ${w}×${h} at ${P.fps} fps. Export plays it through once in real time, so it takes ${fmt(total(), true)}.</p>
      <div class="f-row">
        <div class="f"><label for="xFmt">Format</label><select id="xFmt">${fm.map(([e, m]) => `<option value="${esc(m)}">${e.toUpperCase()}${e === 'mp4' ? ' (plays everywhere)' : ''}</option>`).join('')}</select></div>
        <div class="f"><label for="xQ">Quality</label><select id="xQ"><option value="1">Standard</option><option value="2" selected>High</option><option value="3">Maximum</option></select></div>
      </div>
      <div class="checks"><label><input type="checkbox" id="xHear"> Play the sound while exporting</label></div>
      <p class="hint">Keep this tab open and in front until it finishes: browsers pause pages in background tabs.</p>
      <div class="vs-row"><button class="btn btn-primary" type="button" id="xGo">Start export</button></div>`);
    $('#xGo').addEventListener('click', () => runExport($('#xFmt').value, +$('#xQ').value, $('#xHear').checked));
  }
  async function runExport(mime, q, hear) {
    ensureAC();
    const [w, h] = dims(), px = w * h;
    const vbr = Math.round(px * P.fps * [0, 0.08, 0.14, 0.24][q]);
    $('#modalBody').innerHTML = `<p id="xMsg">Getting ready…</p><div class="vs-prog"><i id="xBar"></i></div><div class="vs-row"><button class="btn" type="button" id="xCancel">Cancel</button></div>`;
    $('#xCancel').addEventListener('click', () => exporting && exporting.cancel());
    const stream = cv.captureStream(P.fps);
    let dest = null;
    if (ac) { dest = ac.createMediaStreamDestination(); master.connect(dest); dest.stream.getAudioTracks().forEach(t => stream.addTrack(t)); monitor.gain.value = hear ? 1 : 0; }
    let rec;
    try { rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: vbr, audioBitsPerSecond: 192000 }); }
    catch (e) { $('#xMsg').textContent = 'This browser refused to record in that format. Try the other one.'; cleanupExport(); return; }
    const chunks = []; let cancelled = false;
    rec.ondataavailable = e => { if (e.data && e.data.size) chunks.push(e.data); };
    function cleanupExport() {
      stream.getTracks().forEach(t => t.stop());
      if (dest) try { master.disconnect(dest); } catch (e) { /* ignore */ }
      if (monitor) monitor.gain.value = 1;
      exporting = null;
    }
    exporting = {
      progress(p) { const b = $('#xBar'); if (b) b.style.width = (p * 100).toFixed(1) + '%'; const m = $('#xMsg'); if (m) m.textContent = `Recording… ${fmt(curT)} of ${fmt(total())}`; },
      finish() { if (rec.state !== 'inactive') setTimeout(() => rec.stop(), 150); },
      cancel() { cancelled = true; pause(); if (rec.state !== 'inactive') rec.stop(); }
    };
    rec.onstop = async () => {
      cleanupExport();
      if (cancelled) { $('#modal').hidden = true; toast('Export cancelled.'); return; }
      const ext = /mp4/.test(mime) ? 'mp4' : 'webm';
      let blob = new Blob(chunks, { type: mime.split(';')[0] });
      if (ext === 'webm') blob = await fixWebmDuration(blob, total() * 1000);
      const url = URL.createObjectURL(blob);
      const name = (P.name || 'video').replace(/[^\w\- ×#]+/g, '').replace(/\s+/g, '-').replace(/[×#]/g, '').replace(/-+/g, '-') || 'video';
      $('#modalBody').innerHTML = `<div class="vs-out"><video controls playsinline src="${url}"></video></div>
        <p>${ext.toUpperCase()}, ${(blob.size / 1048576).toFixed(1)} MB.</p>
        <div class="vs-row"><a class="btn btn-primary" href="${url}" download="${esc(name)}.${ext}">Download ${ext.toUpperCase()}</a><button class="btn" type="button" id="xAgain">Export again</button></div>`;
      $('#xAgain').addEventListener('click', openExport);
    };
    // prime the first frame, then record while playing through once
    seek(0);
    const t0 = performance.now();
    const notReady = () => L.some(it => it.start === 0 && media.get(it.c.mediaId).kind === 'video' && els.has(it.c.id) && (els.get(it.c.id).el.readyState < 2 || els.get(it.c.id).el.seeking));
    while (notReady()) {
      if (cancelled || performance.now() - t0 > 4000) break;
      await new Promise(r => setTimeout(r, 50));
    }
    if (cancelled) return;
    draw(0);
    rec.start(500);
    play();
  }

  // ---------- misc UI ----------
  let toastT = 0;
  function toast(msg) {
    let t = $('#vsToast');
    if (!t) { t = document.createElement('div'); t.id = 'vsToast'; t.setAttribute('role', 'status'); t.className = 'toast'; t.style.cssText = 'position:fixed;left:50%;bottom:20px;transform:translateX(-50%);z-index:60;background:var(--ink);color:var(--surface);padding:10px 16px;border-radius:4px;font-size:13px;box-shadow:0 4px 16px rgba(0,0,0,.2);max-width:90vw'; document.body.appendChild(t); }
    t.textContent = msg; t.hidden = false;
    clearTimeout(toastT); toastT = setTimeout(() => { t.hidden = true; }, 3200);
  }
  function bindUI() {
    $('#playBtn').addEventListener('click', () => (playing ? pause() : play()));
    $('#toStart').addEventListener('click', () => seek(0));
    $('#toEnd').addEventListener('click', () => seek(total()));
    $('#stepBack').addEventListener('click', () => { pause(); seek(curT - 1 / P.fps); });
    $('#stepFwd').addEventListener('click', () => { pause(); seek(curT + 1 / P.fps); });
    $('#fullBtn').addEventListener('click', () => { const s = $('#screen'); if (document.fullscreenElement) document.exitFullscreen(); else if (s.requestFullscreen) s.requestFullscreen(); });
    $('#addTextBtn').addEventListener('click', addText);
    $('#splitBtn').addEventListener('click', splitAt);
    $('#dupBtn').addEventListener('click', duplicate);
    $('#delBtn').addEventListener('click', removeSel);
    $('#undoBtn').addEventListener('click', () => restore(undo, redo));
    $('#redoBtn').addEventListener('click', () => restore(redo, undo));
    $('#exportBtn').addEventListener('click', openExport);
    $('#modalClose').addEventListener('click', closeModal);
    $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' && !exporting) closeModal(); });
    $('#zoomIn').addEventListener('input', e => {
      const mid = (scroll.scrollLeft + scroll.clientWidth / 2) / pps;
      pps = +e.target.value; renderTimeline(); scroll.scrollLeft = mid * pps - scroll.clientWidth / 2;
    });
    $('#projName').addEventListener('change', e => change(() => { P.name = e.target.value.trim() || 'Untitled video'; }));
    $('#newProjBtn').addEventListener('click', () => {
      if ((P.clips.length || P.texts.length || P.audio.length) && !confirm('Start a new video? The current edit is replaced (Undo brings it back). Imported media stay in the bin.')) return;
      pause(); change(() => { P = blankProject(); sel = null; }); curT = 0; setCanvasSize(); after();
    });
    scroll.addEventListener('wheel', e => {
      if (!(e.ctrlKey || e.metaKey)) return;
      e.preventDefault();
      const z = $('#zoomIn'), t = xToT(e.clientX), off = e.clientX - scroll.getBoundingClientRect().left;
      pps = clamp(pps * (e.deltaY < 0 ? 1.15 : 1 / 1.15), +z.min, +z.max); z.value = pps;
      renderTimeline(); scroll.scrollLeft = t * pps - off;
    }, { passive: false });
    window.addEventListener('resize', () => renderTimeline());
    window.addEventListener('keydown', e => {
      if (!$('#modal').hidden) { if (e.key === 'Escape') closeModal(); return; }
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'textarea' || tag === 'select' || (tag === 'input' && !/^(range|checkbox)$/.test(e.target.type)) || e.target.isContentEditable) return;
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z') { e.preventDefault(); e.shiftKey ? restore(redo, undo) : restore(undo, redo); return; }
      if (mod && e.key.toLowerCase() === 'y') { e.preventDefault(); restore(redo, undo); return; }
      if (mod) return;
      const k = e.key;
      if (k === ' ') { e.preventDefault(); playing ? pause() : play(); }
      else if (k === 'ArrowLeft' || k === 'ArrowRight') { e.preventDefault(); if (playing) pause(); seek(curT + (k === 'ArrowLeft' ? -1 : 1) * (e.shiftKey ? 1 : 1 / P.fps)); }
      else if (k === 'Home') seek(0);
      else if (k === 'End') seek(total());
      else if (k === 's' || k === 'S') splitAt();
      else if (k === 't' || k === 'T') { e.preventDefault(); addText(); }
      else if (k === 'd' || k === 'D') duplicate();
      else if (k === 'Delete' || k === 'Backspace') { e.preventDefault(); removeSel(); }
      else if (k === 'Escape') select(null);
    });
  }

  // ---------- boot ----------
  async function boot() {
    if (R && R.tbLogo) $('#brandMark').innerHTML = R.tbLogo({ bottletop: false });
    else $('#brandMark').textContent = '#TOGETHERBAND';
    bindUI(); bindBin(); bindInspector(); updateUndoBtns();
    registerLibrary();
    const ok = await DB.open();
    if (ok) await loadMedia();
    else toast('This browser is blocking storage, so imported files are kept only until you close the page.');
    renderBin();
    pps = +$('#zoomIn').value;
    setCanvasSize(); after();
    if (document.fonts) document.fonts.ready.then(requestDraw);
  }
  boot();
})();
