(() => {
  // ---------- Elements ----------
  const $ = (s) => document.querySelector(s);
  const dataEl = $('#data');
  const dlBtn = $('#dlBtn');
  const dlSplit = $('#dlSplit');
  const dlLabel = $('#dlLabel');
  const dlSub = $('#dlSub');
  const copyBtn = $('#copyBtn');
  const colorEl = $('#color');
  const colorHexEl = $('#colorHex');
  const bgColorEl = $('#bgColor');
  const bgColorHexEl = $('#bgColorHex');
  const resolutionChips = $('#resolutionChips');
  const styleTabs = $('#styleTabs');
  const typeChips = $('#typeChips');
  const markerChips = $('#markerChips');
  const marginChips = $('#marginChips');
  const mainEl = $('main');
  const modeSwitch = $('#modeSwitch');
  const modeBtns = [$('#modeQr'), $('#modeBar')];
  const bformatChips = $('#bformatChips');
  const textToggle = $('#textToggle');
  const bgCard = bgColorEl.closest('.color-card');
  const logoInput = $('#logoInput');
  const logoBtn = $('#logoBtn');
  const logoRemove = $('#logoRemove');
  const logoCard = $('#logoCard');
  const logoName = $('#logoName');
  const logoPreview = $('#logoPreview');
  const errorEl = $('#qrError');
  const statusEl = $('#status');
  const previewQREl = $('#previewQR');
  const machineEl = $('#machine');
  const outletEl = $('#outlet');

  // ---------- State ----------
  // dots-h and dots-v join neighbouring dots into horizontal or vertical lines
  const PATTERNS = ['squares', 'dots', 'dots-h', 'dots-v'];
  const MARKERS = ['square', 'rounded', 'circle']; // finder (position) markers
  const FORMATS = ['svg', 'png', 'jpg'];
  const SIZES = [512, 1024, 2048, 4096];
  const MODES = ['qr', 'bar'];
  const BFORMATS = {
    code128: { lib: 'CODE128', error: 'Code 128 supports only standard keyboard characters (no emoji or accents).' },
    ean13: { lib: 'EAN13', error: 'EAN-13 needs 12 digits, or 13 with a correct check digit.' },
    upca: { lib: 'UPC', error: 'UPC-A needs 11 digits, or 12 with a correct check digit.' },
  };
  // Margin choices differ per mode: QR counts modules, a barcode needs a wider quiet zone
  const MARGINS = [0, 1, 2, 3];
  const BMARGINS = [0, 5, 10, 20];

  const DEFAULTS = {
    mode: 'qr',
    bformat: 'code128',
    bmargin: 10,
    btext: true,
    pattern: 'squares',
    markers: 'square',
    ftype: 'svg',
    qrColor: '#000000',
    bgColor: '#FFFFFF',
    resolution: 1024,
    margin: 2,
    transparent: false,
  };
  const cfg = { ...DEFAULTS };

  const styleOf = () => (cfg.pattern === 'squares' ? 'squares' : 'dots');
  const connectOf = () => (cfg.pattern === 'dots-h' ? 'h' : cfg.pattern === 'dots-v' ? 'v' : 'none');

  let logo = null; // { img, url }
  let lastQR = null;
  let lastUrl = null;
  let lastFmt = null;
  let generateTimeout = null;
  let statusTimeout = null;

  // ---------- Helpers ----------
  function isValidHex(hex) {
    return /^#[0-9A-F]{6}$/i.test(hex);
  }

  function normalizeHex(val) {
    if (!val.startsWith('#')) val = '#' + val;
    return val;
  }

  function selectChip(group, btn) {
    group.querySelectorAll('button').forEach((b) => {
      const on = b === btn;
      b.classList.toggle('active', on);
      b.setAttribute(b.hasAttribute('aria-checked') ? 'aria-checked' : 'aria-selected', String(on));
    });
  }

  function clearChips(group) {
    selectChip(group, null);
  }

  function flash(msg) {
    statusEl.textContent = msg;
    clearTimeout(statusTimeout);
    statusTimeout = setTimeout(() => { statusEl.textContent = ''; }, 2500);
  }

  function showError(msg) {
    errorEl.textContent = msg;
    errorEl.classList.remove('hidden');
  }

  function clearError() {
    errorEl.textContent = '';
    errorEl.classList.add('hidden');
  }

  // Validate untrusted state (localStorage, URL hash, recent list)
  function sanitize(raw) {
    const out = {};
    if (!raw || typeof raw !== 'object') return out;
    // Older saved states and links used style + connect instead of one pattern
    const base = raw.pattern !== undefined ? raw.pattern : raw.style;
    if (base === 'dots' && (raw.connect === 'h' || raw.connect === 'v')) out.pattern = `dots-${raw.connect}`;
    else if (PATTERNS.includes(base)) out.pattern = base;
    if (MODES.includes(raw.mode)) out.mode = raw.mode;
    if (Object.keys(BFORMATS).includes(raw.bformat)) out.bformat = raw.bformat;
    if (BMARGINS.includes(Number(raw.bmargin))) out.bmargin = Number(raw.bmargin);
    if (typeof raw.btext === 'boolean') out.btext = raw.btext;
    if (MARKERS.includes(raw.markers)) out.markers = raw.markers;
    if (FORMATS.includes(raw.ftype)) out.ftype = raw.ftype;
    if (typeof raw.qrColor === 'string' && isValidHex(raw.qrColor)) out.qrColor = raw.qrColor.toUpperCase();
    if (typeof raw.bgColor === 'string' && isValidHex(raw.bgColor)) out.bgColor = raw.bgColor.toUpperCase();
    if (SIZES.includes(Number(raw.resolution))) out.resolution = Number(raw.resolution);
    if (MARGINS.includes(Number(raw.margin))) out.margin = Number(raw.margin);
    if (typeof raw.transparent === 'boolean') out.transparent = raw.transparent;
    return out;
  }

  function snapshot() {
    return {
      mode: cfg.mode,
      bformat: cfg.bformat,
      bmargin: cfg.bmargin,
      btext: cfg.btext,
      pattern: cfg.pattern,
      markers: cfg.markers,
      ftype: cfg.ftype,
      qrColor: cfg.qrColor,
      bgColor: cfg.bgColor,
      resolution: cfg.resolution,
      margin: cfg.margin,
      transparent: cfg.transparent,
    };
  }

  // ---------- Colors ----------
  function setQrColor(hex, syncText = true) {
    cfg.qrColor = hex;
    colorEl.value = hex;
    if (syncText) colorHexEl.value = hex;
  }

  // Transparent background = empty field in the background color control
  function renderBgText() {
    bgColorHexEl.value = cfg.transparent ? '' : cfg.bgColor;
  }

  function setTransparent(on, syncText = true) {
    cfg.transparent = on;
    bgCard.classList.toggle('is-transparent', on);
    if (syncText) renderBgText();
  }

  function setBgColor(hex, syncText = true) {
    cfg.bgColor = hex;
    bgColorEl.value = hex;
    if (syncText && !cfg.transparent) bgColorHexEl.value = hex;
  }

  colorEl.addEventListener('input', (e) => {
    setQrColor(e.target.value.toUpperCase());
    generateQR();
  });
  colorHexEl.addEventListener('input', (e) => {
    const val = normalizeHex(e.target.value);
    if (isValidHex(val)) {
      setQrColor(val.toUpperCase(), false);
      generateQR();
    }
  });
  colorHexEl.addEventListener('blur', (e) => {
    const val = normalizeHex(e.target.value);
    if (isValidHex(val)) setQrColor(val.toUpperCase());
    else e.target.value = cfg.qrColor;
  });

  // Picking a color or typing a hex turns transparency off; emptying the field turns it on
  bgColorEl.addEventListener('input', (e) => {
    setTransparent(false, false);
    setBgColor(e.target.value.toUpperCase());
    generateQR();
  });
  bgColorHexEl.addEventListener('input', (e) => {
    const raw = e.target.value.trim();
    if (raw === '') {
      setTransparent(true, false);
      generateQR();
      return;
    }
    const val = normalizeHex(raw);
    if (isValidHex(val)) {
      setTransparent(false, false);
      setBgColor(val.toUpperCase(), false);
      generateQR();
    }
  });
  bgColorHexEl.addEventListener('blur', (e) => {
    const raw = e.target.value.trim();
    const val = normalizeHex(raw);
    if (raw === '') setTransparent(true);
    else if (isValidHex(val)) {
      setTransparent(false, false);
      setBgColor(val.toUpperCase());
    } else renderBgText();
  });

  // ---------- Option controls ----------
  function updateDownloadLabel() {
    dlLabel.textContent = 'Download';
    dlSub.textContent = '';
  }

  function applyFormat(ftype, resolution) {
    cfg.ftype = ftype;
    selectChip(typeChips, typeChips.querySelector(`button[data-type="${ftype}"]`));
    if (ftype === 'svg') {
      resolutionChips.classList.add('disabled');
      selectChip(resolutionChips, resolutionChips.querySelector(`button[data-size="${cfg.resolution}"]`));
    } else {
      resolutionChips.classList.remove('disabled');
      cfg.resolution = resolution;
      selectChip(resolutionChips, resolutionChips.querySelector(`button[data-size="${resolution}"]`));
    }
    // JPG cannot be transparent
    bgColorHexEl.title = ftype === 'jpg' ? 'Transparent background is not available for JPG' : 'Leave empty for a transparent background (SVG and PNG)';
    updateDownloadLabel();
  }

  // Push the whole config into the controls
  function syncUI() {
    applyMode(cfg.mode);
    selectChip(bformatChips, bformatChips.querySelector(`button[data-bformat="${cfg.bformat}"]`));
    selectChip(textToggle, textToggle.querySelector(`button[data-btext="${cfg.btext ? 1 : 0}"]`));
    selectChip(styleTabs, styleTabs.querySelector(`button[data-pattern="${cfg.pattern}"]`));
    selectChip(markerChips, markerChips.querySelector(`button[data-marker="${cfg.markers}"]`));
    setQrColor(cfg.qrColor);
    setBgColor(cfg.bgColor);
    setTransparent(cfg.transparent);
    applyFormat(cfg.ftype, cfg.resolution);
  }

  styleTabs.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-pattern]');
    if (!btn) return;
    selectChip(styleTabs, btn);
    cfg.pattern = btn.dataset.pattern;
    generateQR();
  });

  markerChips.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-marker]');
    if (!btn) return;
    selectChip(markerChips, btn);
    cfg.markers = btn.dataset.marker;
    generateQR();
  });

  // Margin chips are built per mode
  const activeMargin = () => (cfg.mode === 'bar' ? cfg.bmargin : cfg.margin);

  function renderMarginChips() {
    const values = cfg.mode === 'bar' ? BMARGINS : MARGINS;
    marginChips.textContent = '';
    values.forEach((v) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'chip';
      b.dataset.margin = String(v);
      b.setAttribute('role', 'radio');
      b.textContent = String(v);
      marginChips.appendChild(b);
    });
    selectChip(marginChips, marginChips.querySelector(`button[data-margin="${activeMargin()}"]`));
    $('#marginTitle').textContent = cfg.mode === 'bar' ? 'Quiet zone' : 'Margin';
  }

  marginChips.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-margin]');
    if (!btn) return;
    selectChip(marginChips, btn);
    const v = parseInt(btn.dataset.margin, 10);
    if (cfg.mode === 'bar') cfg.bmargin = v;
    else cfg.margin = v;
    generateQR();
  });

  bformatChips.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-bformat]');
    if (!btn) return;
    selectChip(bformatChips, btn);
    cfg.bformat = btn.dataset.bformat;
    generateQR();
  });

  textToggle.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-btext]');
    if (!btn) return;
    selectChip(textToggle, btn);
    cfg.btext = btn.dataset.btext === '1';
    generateQR();
  });

  // QR code or barcode
  function applyMode(mode) {
    cfg.mode = mode;
    const bar = mode === 'bar';
    mainEl.dataset.mode = mode;
    modeSwitch.setAttribute('aria-checked', String(bar));
    modeBtns[0].setAttribute('aria-pressed', String(!bar));
    modeBtns[1].setAttribute('aria-pressed', String(bar));
    // Transparent hint and download label depend on the mode too
    renderMarginChips();
    updateDownloadLabel();
  }

  function setMode(mode) {
    if (mode === cfg.mode) return;
    applyMode(mode);
    saveSettings();
    generateQR();
  }

  modeSwitch.addEventListener('click', () => setMode(cfg.mode === 'bar' ? 'qr' : 'bar'));
  modeBtns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

  typeChips.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-type]');
    if (!btn) return;
    applyFormat(btn.dataset.type, 1024);
    generateQR(false);
  });

  resolutionChips.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-size]');
    if (!btn) return;
    selectChip(resolutionChips, btn);
    cfg.resolution = parseInt(btn.dataset.size, 10);
    updateDownloadLabel();
    generateQR(false);
  });

  dataEl.addEventListener('input', () => generateQR());

  // ---------- Logo ----------
  const LOGO_MAX_BYTES = 2 * 1024 * 1024;
  // Logo width as a share of the code. Dots hold less ink than squares, so the logo is
  // smaller there (decoder tests: dots stopped scanning above ~14%, squares passed at 30%+).
  const logoPercent = () => (cfg.pattern === 'squares' ? 22 : 14);

  function updateLogoUI() {
    const has = !!logo;
    logoCard.classList.toggle('hidden', !has);
    logoBtn.classList.toggle('hidden', has);
    if (has) {
      logoName.textContent = logo.name;
      logoPreview.src = logo.url;
    }
  }

  logoBtn.addEventListener('click', () => logoInput.click());
  logoName.addEventListener('click', () => logoInput.click());

  logoInput.addEventListener('change', () => {
    const file = logoInput.files && logoInput.files[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|svg\+xml)$/.test(file.type)) {
      flash('Use a PNG, JPG or SVG file');
      logoInput.value = '';
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      flash('Logo is larger than 2 MB');
      logoInput.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        logo = { img, url: reader.result, name: file.name };
        updateLogoUI();
        generateQR();
      };
      img.onerror = () => flash('Could not read this image');
      img.src = reader.result;
    };
    reader.onerror = () => flash('Could not read this file');
    reader.readAsDataURL(file);
  });

  logoRemove.addEventListener('click', () => {
    logo = null;
    logoInput.value = '';
    updateLogoUI();
    generateQR();
  });

  // Square area (in modules) cleared for the logo, or null when there is no logo
  function logoZone(n) {
    if (!logo) return null;
    const side = (n * logoPercent()) / 100;
    const half = side / 2 + 0.5; // half a module of padding
    return { lo: n / 2 - half, hi: n / 2 + half, side };
  }

  // ---------- QR building ----------
  if (window.qrcode && window.qrcode.stringToBytesFuncs && window.qrcode.stringToBytesFuncs['UTF-8']) {
    // Encode non-ASCII text (e.g. Cyrillic) as UTF-8
    window.qrcode.stringToBytes = window.qrcode.stringToBytesFuncs['UTF-8'];
  }

  const MAX_COMFORT_VERSION = 10;

  function version(qr) {
    return (qr.getModuleCount() - 17) / 4;
  }

  function makeQR(text, level, typeNumber = 0) {
    const qr = window.qrcode(typeNumber, level);
    qr.addData(text);
    qr.make();
    return qr;
  }

  // Highest error correction that keeps the code reasonably small.
  // A logo forces H and a larger code, so the logo can't reach the finder patterns.
  function buildQR(text, withLogo) {
    if (withLogo) {
      let qr = makeQR(text, 'H');
      if (version(qr) < 6) qr = makeQR(text, 'H', 6);
      return qr;
    }
    let best = null;
    let lastErr = null;
    for (const level of ['H', 'Q', 'M', 'L']) {
      try {
        const qr = makeQR(text, level);
        best = qr;
        if (version(qr) <= MAX_COMFORT_VERSION) return qr;
      } catch (err) {
        lastErr = err;
      }
    }
    if (best) return best;
    throw lastErr || new Error('Text is too long');
  }

  // ---------- Geometry ----------
  // Path of a (rounded) rectangle; r = 0 gives a plain rectangle
  function rrPath(x, y, w, h, r) {
    if (r <= 0) return `M${x} ${y}H${x + w}V${y + h}H${x}Z`;
    return `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
  }

  // Corner radii in modules: outer ring, ring hole, inner square
  const MARKER_RADII = { square: [0, 0, 0], rounded: [2, 1, 0.8], circle: [3.5, 2.5, 1.5] };

  // Returns drawing primitives in pixel units, shared by the SVG and canvas renderers.
  function buildShapes(qr, cell, off) {
    const n = qr.getModuleCount();
    const zone = logoZone(n);
    const finders = [[0, 0], [0, n - 7], [n - 7, 0]]; // top-left corner of each 7x7 marker
    const inFinder = (r, c) => finders.some(([fr, fc]) => r >= fr && r < fr + 7 && c >= fc && c < fc + 7);
    const on = (r, c) => {
      if (!qr.isDark(r, c) || inFinder(r, c)) return false;
      if (zone && c + 1 > zone.lo && c < zone.hi && r + 1 > zone.lo && r < zone.hi) return false;
      return true;
    };

    const shapes = [];
    const dots = styleOf() === 'dots';

    // A run of `len` modules starting at (r, c), laid out along `axis`
    function emit(r, c, len, axis) {
      const horizontal = axis === 'h';
      const x = off + c * cell;
      const y = off + r * cell;
      const w = horizontal ? len * cell : cell;
      const h = horizontal ? cell : len * cell;
      if (dots && len === 1) shapes.push({ t: 'circle', cx: x + cell / 2, cy: y + cell / 2, r: cell / 2 });
      else shapes.push({ t: 'rect', x, y, w, h, rx: dots ? cell / 2 : 0 });
    }

    if (connectOf() === 'v') {
      for (let c = 0; c < n; c++) {
        let r = 0;
        while (r < n) {
          if (!on(r, c)) { r++; continue; }
          let end = r;
          while (end + 1 < n && on(end + 1, c)) end++;
          emit(r, c, end - r + 1, 'v');
          r = end + 1;
        }
      }
    } else {
      const link = connectOf() === 'h';
      for (let r = 0; r < n; r++) {
        let c = 0;
        while (c < n) {
          if (!on(r, c)) { c++; continue; }
          let end = c;
          while (link && end + 1 < n && on(r, end + 1)) end++;
          emit(r, c, end - c + 1, 'h');
          c = end + 1;
        }
      }
    }

    // Position markers are drawn as whole shapes: a ring and a filled center
    const [ro, ri, rc] = MARKER_RADII[cfg.markers];
    for (const [fr, fc] of finders) {
      const x = off + fc * cell;
      const y = off + fr * cell;
      shapes.push({
        t: 'path',
        evenodd: true,
        d: rrPath(x, y, 7 * cell, 7 * cell, ro * cell) + rrPath(x + cell, y + cell, 5 * cell, 5 * cell, ri * cell),
      });
      shapes.push({ t: 'path', d: rrPath(x + 2 * cell, y + 2 * cell, 3 * cell, 3 * cell, rc * cell) });
    }
    return shapes;
  }

  // Logo placement in pixel units: { x, y, w, h } fitted inside a square
  function logoBox(n, cell, off) {
    const zone = logoZone(n);
    if (!zone) return null;
    const side = zone.side * cell;
    const nw = logo.img.naturalWidth || 1;
    const nh = logo.img.naturalHeight || 1;
    const k = Math.min(side / nw, side / nh);
    const w = nw * k;
    const h = nh * k;
    const cx = off + (n / 2) * cell;
    return { x: cx - w / 2, y: cx - h / 2, w, h };
  }

  // ---------- Renderers ----------
  function isTransparent(opts) {
    return !!(opts && opts.transparent);
  }

  function renderQrSVG(qr, opts) {
    const n = qr.getModuleCount();
    const cell = 8;
    const quiet = cfg.margin;
    const size = (n + 2 * quiet) * cell;
    const off = quiet * cell;
    const xmlns = 'http://www.w3.org/2000/svg';
    const xlink = 'http://www.w3.org/1999/xlink';
    const mk = (name, attrs) => {
      const el = document.createElementNS(xmlns, name);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      return el;
    };

    const svg = mk('svg', { viewBox: `0 0 ${size} ${size}`, width: size, height: size });
    svg.setAttribute('xmlns', xmlns);
    svg.setAttribute('xmlns:xlink', xlink);

    if (!isTransparent(opts)) {
      svg.appendChild(mk('rect', { fill: cfg.bgColor, width: size, height: size }));
    }

    const g = mk('g', { fill: cfg.qrColor });
    svg.appendChild(g);
    for (const s of buildShapes(qr, cell, off)) {
      if (s.t === 'circle') {
        g.appendChild(mk('circle', { cx: s.cx, cy: s.cy, r: s.r }));
      } else if (s.t === 'path') {
        const attrs = { d: s.d };
        if (s.evenodd) attrs['fill-rule'] = 'evenodd';
        g.appendChild(mk('path', attrs));
      } else {
        const attrs = { x: s.x, y: s.y, width: s.w, height: s.h };
        if (s.rx) { attrs.rx = s.rx; attrs.ry = s.rx; }
        g.appendChild(mk('rect', attrs));
      }
    }

    const box = logoBox(n, cell, off);
    if (box) {
      const image = mk('image', { x: box.x, y: box.y, width: box.w, height: box.h, href: logo.url });
      image.setAttributeNS(xlink, 'xlink:href', logo.url);
      svg.appendChild(image);
    }
    return svg;
  }

  function renderQrCanvas(qr, targetSize, opts) {
    const n = qr.getModuleCount();
    const quiet = cfg.margin;
    const scale = Math.max(1, Math.floor(targetSize / (n + 2 * quiet)));
    const size = scale * (n + 2 * quiet);
    const c = document.createElement('canvas');
    c.width = size;
    c.height = size;
    const ctx = c.getContext('2d');

    if (!isTransparent(opts)) {
      ctx.fillStyle = cfg.bgColor;
      ctx.fillRect(0, 0, size, size);
    }

    ctx.fillStyle = cfg.qrColor;
    const off = scale * quiet;
    for (const s of buildShapes(qr, scale, off)) {
      if (s.t === 'circle') {
        ctx.beginPath();
        ctx.arc(s.cx, s.cy, s.r, 0, Math.PI * 2);
        ctx.fill();
      } else if (s.t === 'path') {
        ctx.fill(new Path2D(s.d), s.evenodd ? 'evenodd' : 'nonzero');
      } else if (s.rx) {
        // Rounded rectangle; the radius can't exceed half of the short side
        const r = Math.min(s.rx, s.w / 2, s.h / 2);
        ctx.beginPath();
        ctx.moveTo(s.x + r, s.y);
        ctx.arcTo(s.x + s.w, s.y, s.x + s.w, s.y + s.h, r);
        ctx.arcTo(s.x + s.w, s.y + s.h, s.x, s.y + s.h, r);
        ctx.arcTo(s.x, s.y + s.h, s.x, s.y, r);
        ctx.arcTo(s.x, s.y, s.x + s.w, s.y, r);
        ctx.closePath();
        ctx.fill();
      } else {
        ctx.fillRect(s.x, s.y, s.w, s.h);
      }
    }

    const box = logoBox(n, scale, off);
    if (box) ctx.drawImage(logo.img, box.x, box.y, box.w, box.h);
    return c;
  }

  // ---------- Barcode ----------
  const BAR_FONT = '"Inter", Arial, Helvetica, sans-serif';

  // Encode text into bars. Returns segments of '1' (bar) and '0' (space) modules;
  // each segment may carry the digits printed under it.
  function buildBarcode(text) {
    if (typeof window.JsBarcode !== 'function') throw new Error('Barcode library missing');
    const fmt = BFORMATS[cfg.bformat];
    const out = {};
    try {
      window.JsBarcode(out, text, { format: fmt.lib });
    } catch (err) {
      const e = new Error(fmt.error);
      e.barcode = true;
      throw e;
    }
    const segs = out.encodings.map((e) => ({ bits: e.data, text: e.text || '' }));
    return { kind: 'bar', segs, modules: segs.reduce((a, g) => a + g.bits.length, 0) };
  }

  // Layout in modules: quiet zone, bars, optional text line
  function barLayout(m) {
    const quiet = cfg.bmargin;
    const padV = Math.min(quiet, 10);
    const barH = 45;
    const textH = cfg.btext ? 16 : 0;
    return {
      quiet,
      padV,
      barH,
      textH,
      w: m.modules + 2 * quiet,
      h: padV * 2 + barH + textH,
    };
  }

  // Bars as rectangles and text items, in pixel units for the given module size
  function barShapes(m, cell) {
    const L = barLayout(m);
    const rects = [];
    const texts = [];
    let x = L.quiet;
    m.segs.forEach((g) => {
      let i = 0;
      while (i < g.bits.length) {
        if (g.bits[i] !== '1') { i++; continue; }
        let j = i;
        while (j + 1 < g.bits.length && g.bits[j + 1] === '1') j++;
        rects.push({ x: (x + i) * cell, y: L.padV * cell, w: (j - i + 1) * cell, h: L.barH * cell });
        i = j + 1;
      }
      if (cfg.btext && g.text) {
        texts.push({
          s: g.text,
          x: (x + g.bits.length / 2) * cell,
          y: (L.padV + L.barH + 13) * cell,
          w: g.bits.length * cell,
          fit: m.segs.length > 1, // EAN and UPC digits are fitted to their half
        });
      }
      x += g.bits.length;
    });
    return { L, rects, texts, fontSize: 12 * cell };
  }

  function renderBarSVG(m, opts) {
    const cell = 4;
    const { L, rects, texts, fontSize } = barShapes(m, cell);
    const xmlns = 'http://www.w3.org/2000/svg';
    const mk = (name, attrs) => {
      const el = document.createElementNS(xmlns, name);
      for (const k in attrs) el.setAttribute(k, attrs[k]);
      return el;
    };
    const W = L.w * cell;
    const H = L.h * cell;
    const svg = mk('svg', { viewBox: `0 0 ${W} ${H}`, width: W, height: H });
    svg.setAttribute('xmlns', xmlns);
    if (!isTransparent(opts)) svg.appendChild(mk('rect', { fill: cfg.bgColor, width: W, height: H }));
    const g = mk('g', { fill: cfg.qrColor, 'shape-rendering': 'crispEdges' });
    rects.forEach((r) => g.appendChild(mk('rect', { x: r.x, y: r.y, width: r.w, height: r.h })));
    svg.appendChild(g);
    const tg = mk('g', { fill: cfg.qrColor, 'font-family': BAR_FONT, 'font-weight': 500, 'font-size': fontSize, 'text-anchor': 'middle' });
    texts.forEach((t) => {
      const el = mk('text', { x: t.x, y: t.y });
      if (t.fit) {
        el.setAttribute('textLength', t.w - 2 * cell);
        el.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      }
      el.textContent = t.s;
      tg.appendChild(el);
    });
    svg.appendChild(tg);
    return svg;
  }

  function renderBarCanvas(m, targetSize, opts) {
    const L = barLayout(m);
    const cell = Math.max(1, Math.floor(targetSize / L.w));
    const { rects, texts, fontSize } = barShapes(m, cell);
    const c = document.createElement('canvas');
    c.width = L.w * cell;
    c.height = L.h * cell;
    const ctx = c.getContext('2d');
    if (!isTransparent(opts)) {
      ctx.fillStyle = cfg.bgColor;
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.fillStyle = cfg.qrColor;
    rects.forEach((r) => ctx.fillRect(r.x, r.y, r.w, r.h));
    ctx.font = `500 ${fontSize}px ${BAR_FONT}`;
    ctx.textAlign = 'center';
    texts.forEach((t) => ctx.fillText(t.s, t.x, t.y, t.fit ? t.w - 2 * cell : undefined));
    return c;
  }

  // One entry point for both kinds of code
  const renderSVG = (m, opts) => (m.kind === 'bar' ? renderBarSVG(m, opts) : renderQrSVG(m, opts));
  const renderCanvas = (m, size, opts) => (m.kind === 'bar' ? renderBarCanvas(m, size, opts) : renderQrCanvas(m, size, opts));

  async function toBlobUrl(canvas, mime) {
    return new Promise((resolve) => {
      if (canvas.toBlob) {
        canvas.toBlob((b) => resolve(URL.createObjectURL(b)), mime, 0.92);
      } else {
        const dataUrl = canvas.toDataURL(mime, 0.92);
        fetch(dataUrl).then((r) => r.blob()).then((b) => resolve(URL.createObjectURL(b)));
      }
    });
  }

  // ---------- Printing ----------
  // The sheet in photo units, the same as --u in the styles
  const SHEET = { w: 425, lead: 75, tail: 16, side: 24, scale: 3 };
  // How much the sheet bends: wider at the bottom, the middle hangs lower than the edges,
  // a slight drift to the side, rows packed tighter where the paper turns to the viewer
  const BEND = { flare: 0.07, bow: 11, drift: 4, pack: 0.04 };
  let lastPrint = null;

  const grain = new Image(); // fibres and soft creases
  grain.onload = () => { if (lastPrint) drawSheet(lastPrint); };
  grain.src = 'other/paper.webp';

  function newCanvas(w, h) {
    const c = document.createElement('canvas');
    c.width = Math.round(w);
    c.height = Math.round(h);
    return c;
  }

  // Canvas text doesn't wait for the web font, so redraw the digits once it is ready
  document.fonts.load('500 48px Inter', '0123456789').then(() => {
    if (lastQR && lastQR.kind === 'bar') generateQR(false);
  }, () => {});

  // Flat sheet: blank lead, code, torn bottom edge, paper texture
  function flatSheet({ code, transparent, bg }) {
    const { w, lead, tail, scale } = SHEET;
    const codeH = (w * code.height) / code.width;
    const h = lead + codeH + tail;
    const c = newCanvas(w * scale, h * scale);
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);

    let seed = 11; // fixed, so the tear is the same on every sheet
    const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(w, 0);
    for (let x = w, i = 0; x > 0; x -= 2.4 + rnd() * 0.8, i++) {
      ctx.lineTo(x, h - (i % 2 ? rnd() * 2.4 : 5 + rnd() * 1.6));
    }
    ctx.lineTo(0, h - 5);
    ctx.closePath();
    ctx.clip();

    ctx.fillStyle = transparent ? '#fff' : bg;
    ctx.fillRect(0, 0, w, h);
    if (transparent) {
      const cell = 10;
      ctx.fillStyle = '#ddd';
      for (let y = 0; y * cell < h; y++) {
        for (let x = y % 2; x * cell < w; x += 2) ctx.fillRect(x * cell, y * cell, cell, cell);
      }
    }
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(code, 0, lead, w, codeH);

    ctx.globalCompositeOperation = 'multiply';
    if (grain.complete && grain.naturalWidth) {
      ctx.drawImage(grain, 0, 0, w, (w * grain.naturalHeight) / grain.naturalWidth);
    }
    // Light comes from the front: the sides of the bent sheet turn away from it
    const sides = ctx.createLinearGradient(0, 0, w, 0);
    sides.addColorStop(0, 'rgba(60, 56, 52, 0.2)');
    sides.addColorStop(0.16, 'rgba(60, 56, 52, 0.05)');
    sides.addColorStop(0.42, 'rgba(60, 56, 52, 0)');
    sides.addColorStop(0.78, 'rgba(60, 56, 52, 0.07)');
    sides.addColorStop(1, 'rgba(60, 56, 52, 0.26)');
    ctx.fillStyle = sides;
    ctx.fillRect(0, 0, w, h);
    // Soft shade where the sheet starts to turn towards the viewer
    const turn = ctx.createLinearGradient(0, 0, 0, h);
    turn.addColorStop(0.2, 'rgba(60, 56, 52, 0)');
    turn.addColorStop(0.62, 'rgba(60, 56, 52, 0.1)');
    turn.addColorStop(1, 'rgba(60, 56, 52, 0)');
    ctx.fillStyle = turn;
    ctx.fillRect(0, 0, w, h);
    return c;
  }

  // Bend in two passes: rows get wider and shift, then columns stretch into an arc
  function drawSheet(print) {
    const { w, side, scale } = SHEET;
    const flat = flatSheet(print);
    const H = flat.height;
    const W = Math.round((w + side * 2) * scale);

    const rows = newCanvas(W, H);
    const rctx = rows.getContext('2d');
    for (let y = 0; y < H; y++) {
      const v = y / H;
      const src = (v + BEND.pack * (v * v * v - v)) * H;
      const rowW = flat.width * (1 + BEND.flare * v * v);
      rctx.drawImage(flat, 0, Math.min(src, H - 1), flat.width, 1, (W - rowW) / 2 + BEND.drift * scale * v * v, y, rowW, 1);
    }

    previewQREl.width = W;
    previewQREl.height = H + Math.ceil(BEND.bow * scale);
    const ctx = previewQREl.getContext('2d');
    const step = 2;
    for (let x = 0; x < W; x += step) {
      const k = (x + step / 2) / W * 2 - 1;
      ctx.drawImage(rows, x, 0, step, H, x, 0, step, H + BEND.bow * scale * (1 - k * k));
    }
    outletEl.style.setProperty('--ratio', print.code.height / print.code.width);
  }

  // The sheet goes back into the machine and waits there for the next code
  function retractSheet() {
    outletEl.classList.add('raised');
  }

  function releaseSheet(animate) {
    if (!outletEl.classList.contains('raised')) return;
    outletEl.classList.toggle('instant', !animate);
    outletEl.getBoundingClientRect(); // apply the new size before the sheet moves
    outletEl.classList.remove('raised');
    if (!animate) {
      outletEl.getBoundingClientRect();
      outletEl.classList.remove('instant');
    }
  }

  function printSheet(code, transparent, animate) {
    const first = !lastPrint;
    lastPrint = { code, transparent, bg: cfg.bgColor };
    previewQREl.classList.remove('stale');
    drawSheet(lastPrint);
    releaseSheet(animate || !first);
    if (animate) {
      machineEl.querySelector('.lamp').animate([{ opacity: 1 }, { opacity: 0 }], { duration: 500, easing: 'ease-out' });
    }
  }

  // ---------- Generation ----------
  function revoke() {
    if (lastUrl) {
      URL.revokeObjectURL(lastUrl);
      lastUrl = null;
    }
  }

  function setActionsEnabled(enabled) {
    dlBtn.disabled = !enabled;
    copyBtn.disabled = !enabled;
  }

  function generateQR(animate = true) {
    const text = (dataEl.value || '').trim();
    const main = mainEl;

    if (!text) {
      lastQR = null;
      clearError();
      setActionsEnabled(false);
      clearTimeout(generateTimeout);
      retractSheet();
      lastPrint = null;
      main.querySelectorAll('.row').forEach((section) => {
        if (!section.contains(dataEl)) {
          section.classList.add('disabled-content');
        }
      });
      dlSplit.classList.add('disabled-content');
      return;
    }

    main.querySelectorAll('.row').forEach((section) => section.classList.remove('disabled-content'));
    dlSplit.classList.remove('disabled-content');

    if (cfg.mode === 'qr' && typeof window.qrcode !== 'function') {
      showError('The QR library failed to load. Reload the page.');
      return;
    }

    if (animate) retractSheet();
    clearTimeout(generateTimeout);
    generateTimeout = setTimeout(async () => {
      revoke();
      setActionsEnabled(false);

      let qr;
      try {
        qr = cfg.mode === 'bar' ? buildBarcode(text) : buildQR(text, !!logo);
      } catch (err) {
        // Keep the last valid preview, but dim it and block export
        lastQR = null;
        showError(err && err.barcode ? err.message : 'Text is too long for a QR code. Shorten it and try again.');
        previewQREl.classList.add('stale');
        if (lastPrint) releaseSheet(true);
        return;
      }
      clearError();
      lastQR = qr;

      const transparent = cfg.transparent && cfg.ftype !== 'jpg';
      const svg = renderSVG(qr, { transparent });
      printSheet(renderCanvas(qr, 1400, { transparent }), transparent, animate);

      if (cfg.ftype === 'svg') {
        const blob = new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' });
        lastUrl = URL.createObjectURL(blob);
        lastFmt = 'svg';
      } else {
        const canvas = renderCanvas(qr, cfg.resolution, { transparent });
        const mime = cfg.ftype === 'jpg' ? 'image/jpeg' : 'image/png';
        lastUrl = await toBlobUrl(canvas, mime);
        lastFmt = cfg.ftype;
      }

      setActionsEnabled(true);
    }, 300);
  }

  // ---------- Download, copy, link ----------
  function fileSlug(text) {
    let t = text;
    try {
      const u = new URL(text);
      t = u.hostname.replace(/^www\./, '') + u.pathname;
    } catch (e) { /* not a URL */ }
    t = t.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, '-').replace(/^-+/, '').slice(0, 40).replace(/-+$/, '');
    const prefix = cfg.mode === 'bar' ? 'barcode' : 'qr';
    return t ? `${prefix}-${t}` : `${prefix}-code`;
  }

  dlBtn.addEventListener('click', () => {
    if (!lastUrl) return;
    const a = document.createElement('a');
    a.href = lastUrl;
    a.download = `${fileSlug(dataEl.value.trim())}.${lastFmt}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  const canCopyImage = !!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem);
  if (!canCopyImage) copyBtn.classList.add('hidden');

  copyBtn.addEventListener('click', async () => {
    if (!lastQR) return;
    const qr = lastQR;
    const size = cfg.ftype === 'svg' ? 1024 : cfg.resolution;
    const blobPromise = new Promise((resolve, reject) => {
      renderCanvas(qr, size, { transparent: cfg.transparent }).toBlob(
        (b) => (b ? resolve(b) : reject(new Error('no blob'))),
        'image/png'
      );
    });
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
      flash('Image copied');
    } catch (err) {
      flash('Copying images is not supported here');
    }
  });

  // k (connect) is only read, for links made before patterns were merged
  const HASH_KEYS = { d: 'text', s: 'pattern', c: 'qrColor', b: 'bgColor', f: 'ftype', r: 'resolution', m: 'margin', k: 'connect', e: 'markers', t: 'transparent', a: 'mode', g: 'bformat', q: 'bmargin', n: 'btext' };

  function stateToHash() {
    const p = new URLSearchParams();
    p.set('d', dataEl.value.trim());
    p.set('s', cfg.pattern);
    p.set('c', cfg.qrColor.slice(1));
    p.set('b', cfg.bgColor.slice(1));
    p.set('f', cfg.ftype);
    p.set('r', String(cfg.resolution));
    p.set('m', String(cfg.margin));
    p.set('e', cfg.markers);
    p.set('t', cfg.transparent ? '1' : '0');
    p.set('a', cfg.mode);
    p.set('g', cfg.bformat);
    p.set('q', String(cfg.bmargin));
    p.set('n', cfg.btext ? '1' : '0');
    return p.toString();
  }

  function hashToState(hash) {
    const p = new URLSearchParams(hash.replace(/^#/, ''));
    if (!p.has('d')) return null;
    const raw = {};
    for (const key in HASH_KEYS) if (p.has(key)) raw[HASH_KEYS[key]] = p.get(key);
    if (raw.qrColor) raw.qrColor = '#' + raw.qrColor;
    if (raw.bgColor) raw.bgColor = '#' + raw.bgColor;
    if (raw.transparent !== undefined) raw.transparent = raw.transparent === '1';
    if (raw.btext !== undefined) raw.btext = raw.btext === '1';
    return { text: raw.text || '', settings: sanitize(raw) };
  }

  // ---------- Persistence ----------
  const LS_SETTINGS = 'qrm.settings';

  function lsGet(key, fallback) {
    try {
      const v = localStorage.getItem(key);
      return v ? JSON.parse(v) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  function lsSet(key, value) {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch (e) { /* storage unavailable or full */ }
  }

  function saveSettings() {
    lsSet(LS_SETTINGS, snapshot());
  }

  // Save settings whenever a control changes
  [styleTabs, markerChips, marginChips, bformatChips, textToggle, typeChips, resolutionChips, colorEl, colorHexEl, bgColorEl, bgColorHexEl].forEach((el) => {
    el.addEventListener('click', () => setTimeout(saveSettings, 0));
    el.addEventListener('input', () => setTimeout(saveSettings, 0));
    el.addEventListener('change', () => setTimeout(saveSettings, 0));
  });

  // ---------- Init ----------
  Object.assign(cfg, sanitize(lsGet(LS_SETTINGS, {})));
  const fromHash = hashToState(location.hash);
  if (fromHash) {
    Object.assign(cfg, fromHash.settings);
    dataEl.value = fromHash.text;
  }
  syncUI();
  updateLogoUI();
  generateQR(!fromHash);

  // ---------- Eyes: pupils follow the pointer ----------
  const pupils = Array.from(document.querySelectorAll('.pupil'));
  const eyes = pupils.map((pupil) => ({
    pupil,
    white: pupil.closest('.white'),
    cx: 0,
    cy: 0,
    x: 0,
    y: 0,
  }));

  // Pupils dilate in the dark and shrink in the light
  const PUPIL_SCALE = { dark: 1.25, light: 0.85 };
  let scaleTarget = PUPIL_SCALE.dark;
  let scaleNow = scaleTarget;
  let whiteR = 0;
  let pupilR = 0;
  const sensitivity = 0.12;
  let pointer = null;

  function measure() {
    const e = eyes[0];
    if (!e) return;
    whiteR = e.white.offsetWidth / 2;
    pupilR = e.pupil.offsetWidth / 2; // layout size, unaffected by the scale transform
    eyes.forEach((s) => {
      const r = s.white.getBoundingClientRect();
      s.cx = r.left + r.width / 2;
      s.cy = r.top + r.height / 2;
    });
  }
  measure();
  window.addEventListener('resize', measure);
  window.addEventListener('scroll', measure, { passive: true });

  // One loop moves the pupils and animates their size, so a pupil can never leave the white:
  // the allowed offset is recomputed from the current size on every frame.
  let rafId = null;
  let lastTime = 0;
  function tick(now) {
    const dt = Math.min(64, lastTime ? now - lastTime : 16);
    lastTime = now;
    const kPos = 1 - Math.exp(-dt / 70);
    const kScale = 1 - Math.exp(-dt / 90);

    scaleNow += (scaleTarget - scaleNow) * kScale;
    if (Math.abs(scaleTarget - scaleNow) < 0.002) scaleNow = scaleTarget;
    const limit = Math.max(0, whiteR - pupilR * scaleNow);

    let moving = scaleNow !== scaleTarget;
    eyes.forEach((s) => {
      let tx = 0;
      let ty = 0;
      if (pointer) {
        const dx = pointer.x - s.cx;
        const dy = pointer.y - s.cy;
        const dist = Math.hypot(dx, dy) || 1;
        const mag = Math.min(limit, dist * sensitivity);
        tx = (dx / dist) * mag;
        ty = (dy / dist) * mag;
      }
      s.x += (tx - s.x) * kPos;
      s.y += (ty - s.y) * kPos;
      const d = Math.hypot(s.x, s.y);
      if (d > limit) {
        s.x *= limit / d;
        s.y *= limit / d;
      }
      if (Math.abs(tx - s.x) > 0.05 || Math.abs(ty - s.y) > 0.05) moving = true;
      s.pupil.style.transform = `translate3d(${s.x.toFixed(2)}px, ${s.y.toFixed(2)}px, 0) scale(${scaleNow.toFixed(3)})`;
    });

    // Idle: stop the loop until the pointer moves or the theme changes
    rafId = moving ? requestAnimationFrame(tick) : null;
    if (!moving) lastTime = 0;
  }

  function wake() {
    if (rafId === null && !document.hidden) rafId = requestAnimationFrame(tick);
  }

  function track(clientX, clientY) {
    pointer = { x: clientX, y: clientY };
    wake();
  }

  document.addEventListener('pointermove', (e) => track(e.clientX, e.clientY), { passive: true });
  document.addEventListener('pointerdown', (e) => track(e.clientX, e.clientY), { passive: true });
  // Touch fallback: pointer events are cancelled once the browser starts scrolling
  const onTouch = (e) => {
    const t = e.touches[0];
    if (t) track(t.clientX, t.clientY);
  };
  document.addEventListener('touchstart', onTouch, { passive: true });
  document.addEventListener('touchmove', onTouch, { passive: true });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      if (rafId !== null) cancelAnimationFrame(rafId);
      rafId = null;
      lastTime = 0;
    } else {
      wake();
    }
  });

  // ---------- Pupils ----------
  scaleTarget = PUPIL_SCALE.dark;
  scaleNow = scaleTarget;
  measure();
  tick(performance.now());
})();
