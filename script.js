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

  // ---------- State ----------
  // dots-h and dots-v join neighbouring dots into horizontal or vertical lines
  const PATTERNS = ['squares', 'dots', 'dots-h', 'dots-v'];
  const MARKERS = ['square', 'rounded', 'circle']; // finder (position) markers
  const FORMATS = ['png', 'jpg', 'svg', 'eps', 'pdf'];
  const VECTOR = ['svg', 'eps', 'pdf']; // the size in pixels does not matter for these
  const SIZES = [512, 1024, 2048, 4096];
  const MODES = ['qr', 'bar'];
  const BFORMATS = {
    code128: { lib: 'CODE128', error: 'Code 128 supports only standard keyboard characters (no emoji or accents).' },
    ean13: { lib: 'EAN13', error: 'EAN-13 needs 12 digits, or 13 with a correct check digit.' },
    upca: { lib: 'UPC', error: 'UPC-A needs 11 digits, or 12 with a correct check digit.' },
  };
  // Margin choices differ per mode: QR counts modules, a barcode needs a wider quiet zone
  const MARGINS = [0, 1, 2, 3, 4];
  const BMARGINS = [0, 5, 10, 20];

  const DEFAULTS = {
    mode: 'qr',
    bformat: 'code128',
    bmargin: 10,
    btext: true,
    pattern: 'squares',
    markers: 'square',
    ftype: 'png',
    qrColor: '#000000',
    bgColor: '#FFFFFF',
    resolution: 512,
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
  let job = 0; // number of the latest generation; older ones drop their file
  let statusTimeout = null;
  let copiedTimeout = null;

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

  function flash(msg, quiet = false) {
    statusEl.textContent = msg;
    statusEl.classList.toggle('quiet', quiet);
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

  // With the alpha attribute Safari gives "color(srgb 1 0.5 0 / 0)", other browsers "#ff8000".
  // Without it a transparent color would come as black.
  function parsePicked(value) {
    if (isValidHex(value)) return { hex: value.toUpperCase(), alpha: 1 };
    const [r, g, b, alpha = 1] = (value.replace('srgb', '').match(/[\d.]+(e-?\d+)?/gi) || [0, 0, 0]).map(Number);
    const hex = '#' + [r, g, b].map((v) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
    return { hex, alpha };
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
    const { hex, alpha } = parsePicked(e.target.value);
    // The picker itself is not touched here: that would move its opacity slider back
    if (alpha > 0) cfg.bgColor = hex;
    setTransparent(alpha === 0);
    generateQR();
  });
  bgColorEl.addEventListener('change', () => {
    if (!cfg.transparent) setBgColor(cfg.bgColor);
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
    if (VECTOR.includes(ftype)) {
      resolutionChips.classList.add('disabled');
      selectChip(resolutionChips, resolutionChips.querySelector(`button[data-size="${cfg.resolution}"]`));
    } else {
      resolutionChips.classList.remove('disabled');
      cfg.resolution = resolution;
      selectChip(resolutionChips, resolutionChips.querySelector(`button[data-size="${resolution}"]`));
    }
    // JPG cannot be transparent
    bgColorHexEl.title = ftype === 'jpg' ? 'Transparent background is not available for JPG' : 'Leave empty for a transparent background (all formats except JPG)';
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
    $('#marginTitle').textContent = cfg.mode === 'bar' ? 'Quiet zone' : 'Margins';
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

  modeBtns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

  typeChips.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-type]');
    if (!btn) return;
    applyFormat(btn.dataset.type, cfg.resolution);
    generateQR();
  });

  resolutionChips.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-size]');
    if (!btn) return;
    selectChip(resolutionChips, btn);
    cfg.resolution = parseInt(btn.dataset.size, 10);
    updateDownloadLabel();
    generateQR();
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

  // ---------- EPS and PDF ----------
  // Both are drawn from one description: size, background, path segments, texts and the logo.
  // Coordinates go down from the top-left corner, like in SVG; the files flip the axis themselves.
  const num = (v) => String(+v.toFixed(3));
  const rgb = (hex) => [1, 3, 5].map((i) => num(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');

  // Segments of a path made by rrPath: lines and clockwise quarter circles
  function pathSegments(d) {
    const K = 0.5523; // a quarter circle as a Bezier curve
    const out = [];
    let x = 0;
    let y = 0;
    for (const [, cmd, args] of d.matchAll(/([MHVAZ])([^MHVAZ]*)/g)) {
      const a = args.trim().split(/\s+/).map(Number);
      if (cmd === 'Z') { out.push(['z']); continue; }
      const x0 = x;
      const y0 = y;
      if (cmd === 'M') [x, y] = a;
      else if (cmd === 'H') [x] = a;
      else if (cmd === 'V') [y] = a;
      else [x, y] = a.slice(5);
      if (cmd === 'M') out.push(['m', x, y]);
      else if (cmd !== 'A') out.push(['l', x, y]);
      else {
        const dx = (x - x0) * K;
        const dy = (y - y0) * K;
        if ((x - x0) * (y - y0) > 0) out.push(['c', x0 + dx, y0, x, y - dy, x, y]);
        else out.push(['c', x0, y0 + dy, x - dx, y, x, y]);
      }
    }
    return out;
  }

  // The logo as pixels: color and transparency separately
  function logoPixels(box) {
    const k = 512 / Math.max(box.w, box.h);
    const w = Math.max(1, Math.round(box.w * k));
    const h = Math.max(1, Math.round(box.h * k));
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    ctx.drawImage(logo.img, 0, 0, w, h);
    const px = ctx.getImageData(0, 0, w, h).data;
    const color = new Uint8Array(w * h * 3);
    const alpha = new Uint8Array(w * h);
    for (let i = 0; i < w * h; i++) {
      color.set(px.subarray(i * 4, i * 4 + 3), i * 3);
      alpha[i] = px[i * 4 + 3];
    }
    return { ...box, pw: w, ph: h, color, alpha };
  }

  function vectorDrawing(m, opts) {
    const bg = isTransparent(opts) ? null : cfg.bgColor;
    if (m.kind === 'bar') {
      const cell = 4;
      const { L, rects, texts, fontSize } = barShapes(m, cell);
      return {
        w: L.w * cell, h: L.h * cell, bg, ink: cfg.qrColor, fontSize, image: null,
        paths: rects.map((r) => pathSegments(rrPath(r.x, r.y, r.w, r.h, 0))),
        texts: texts.map((t) => ({ s: t.s, x: t.x, y: t.y, fit: t.fit ? t.w - 2 * cell : 0 })),
      };
    }
    const cell = 8;
    const n = m.getModuleCount();
    const size = (n + 2 * cfg.margin) * cell;
    const off = cfg.margin * cell;
    const paths = buildShapes(m, cell, off).map((s) => pathSegments(
      s.t === 'path' ? s.d
        : s.t === 'circle' ? rrPath(s.cx - s.r, s.cy - s.r, 2 * s.r, 2 * s.r, s.r)
          : rrPath(s.x, s.y, s.w, s.h, s.rx || 0)
    ));
    const box = logoBox(n, cell, off);
    return { w: size, h: size, bg, ink: cfg.qrColor, fontSize: 0, paths, texts: [], image: box && logoPixels(box) };
  }

  const bytesOf = (str) => Uint8Array.from(str, (ch) => ch.charCodeAt(0) & 255);

  // zlib compression, or null where the browser can't do it
  async function deflate(bytes) {
    if (typeof CompressionStream !== 'function') return null;
    const stream = new Blob([bytes]).stream().pipeThrough(new CompressionStream('deflate'));
    return new Uint8Array(await new Response(stream).arrayBuffer());
  }

  const psString = (s) => `(${s.replace(/[\\()]/g, '\\$&').replace(/[^ -~]/g, '')})`;
  const segmentsText = (paths) => paths.map((p) => p.map(([op, ...a]) => (op === 'z' ? 'h' : `${a.map(num).join(' ')} ${op}`)).join(' ')).join('\n');

  // Widths of Helvetica characters from space to tilde, in 1/1000 of the font size
  const HELVETICA = [278, 278, 355, 556, 556, 889, 667, 191, 333, 333, 389, 584, 278, 333, 278, 278, 556, 556, 556, 556, 556, 556, 556, 556, 556, 556, 278, 278, 584, 584, 584, 556, 1015, 667, 667, 722, 722, 667, 611, 778, 722, 278, 500, 667, 556, 833, 722, 778, 667, 778, 722, 667, 611, 722, 667, 944, 667, 667, 611, 278, 278, 278, 469, 556, 333, 556, 556, 500, 556, 556, 278, 556, 556, 222, 222, 500, 222, 833, 556, 556, 556, 556, 333, 500, 278, 556, 500, 722, 500, 500, 500, 334, 260, 334, 584];
  const textWidth = (s, size) => [...s].reduce((sum, ch) => sum + (HELVETICA[ch.charCodeAt(0) - 32] || 0), 0) * size / 1000;

  async function toPDF(d) {
    const W = num(d.w);
    const H = num(d.h);
    let page = `1 0 0 -1 0 ${H} cm\n`;
    if (d.bg) page += `${rgb(d.bg)} rg 0 0 ${W} ${H} re f\n`;
    page += `${rgb(d.ink)} rg\n${segmentsText(d.paths)}\nf*\n`;
    d.texts.forEach((t) => {
      const width = textWidth(t.s, d.fontSize);
      const k = t.fit ? t.fit / width : 1;
      page += `BT /F1 ${num(d.fontSize)} Tf ${num(k)} 0 0 -1 ${num(t.x - (width * k) / 2)} ${num(t.y)} Tm ${psString(t.s)} Tj ET\n`;
    });
    const img = d.image;
    if (img) page += `q ${num(img.w)} 0 0 ${num(-img.h)} ${num(img.x)} ${num(img.y + img.h)} cm /Im1 Do Q\n`;

    const objects = [];
    const add = (dict, data) => objects.push({ dict, data });
    const addStream = async (dict, raw) => {
      const packed = await deflate(raw);
      add(`${dict}${packed ? ' /Filter /FlateDecode' : ''}`, packed || raw);
    };
    add('/Type /Catalog /Pages 2 0 R');
    add('/Type /Pages /Kids [3 0 R] /Count 1');
    add(`/Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >>${img ? ' /XObject << /Im1 6 0 R >>' : ''} >>`);
    await addStream('', bytesOf(page));
    add('/Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding');
    if (img) {
      const base = `/Type /XObject /Subtype /Image /Width ${img.pw} /Height ${img.ph} /BitsPerComponent 8`;
      await addStream(`${base} /ColorSpace /DeviceRGB /SMask 7 0 R`, img.color);
      await addStream(`${base} /ColorSpace /DeviceGray`, img.alpha);
    }

    const parts = [];
    let pos = 0;
    const put = (p) => {
      const b = typeof p === 'string' ? bytesOf(p) : p;
      parts.push(b);
      pos += b.length;
    };
    put('%PDF-1.4\n%\xE2\xE3\xCF\xD3\n');
    const offsets = objects.map((o, i) => {
      const at = pos;
      put(`${i + 1} 0 obj\n<< ${o.dict}${o.data ? ` /Length ${o.data.length}` : ''} >>\n`);
      if (o.data) {
        put('stream\n');
        put(o.data);
        put('\nendstream\n');
      }
      put('endobj\n');
      return at;
    });
    const xref = pos;
    put(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
    put(`trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xref}\n%%EOF\n`);
    return new Blob(parts, { type: 'application/pdf' });
  }

  async function toEPS(d) {
    const W = num(d.w);
    const H = num(d.h);
    const out = [
      '%!PS-Adobe-3.0 EPSF-3.0',
      `%%BoundingBox: 0 0 ${Math.ceil(d.w)} ${Math.ceil(d.h)}`,
      `%%HiResBoundingBox: 0 0 ${W} ${H}`,
      '%%LanguageLevel: 3',
      '%%EndComments',
      '10 dict begin gsave',
      '/m /moveto load def /l /lineto load def /c /curveto load def /h /closepath load def',
      `0 ${H} translate 1 -1 scale`,
    ];
    if (d.bg) out.push(`${rgb(d.bg)} setrgbcolor 0 0 ${W} ${H} rectfill`);
    // One fill per shape: old printers limit the length of a path
    out.push(`${rgb(d.ink)} setrgbcolor`);
    d.paths.forEach((p) => out.push(`newpath ${segmentsText([p])} eofill`));
    if (d.texts.length) out.push(`/Helvetica findfont ${num(d.fontSize)} scalefont setfont`);
    d.texts.forEach((t) => {
      const width = textWidth(t.s, d.fontSize);
      const k = t.fit ? t.fit / width : 1;
      out.push(`gsave ${num(t.x - (width * k) / 2)} ${num(t.y)} translate ${num(k)} -1 scale 0 0 moveto ${psString(t.s)} show grestore`);
    });
    const img = d.image;
    if (img) {
      // EPS has no partial transparency, so the logo is laid over the background color
      const back = [1, 3, 5].map((i) => parseInt((d.bg || '#FFFFFF').slice(i, i + 2), 16));
      const flat = img.color.map((v, i) => Math.round(back[i % 3] + ((v - back[i % 3]) * img.alpha[Math.floor(i / 3)]) / 255));
      const packed = await deflate(flat);
      const hex = Array.from(packed || flat, (b) => b.toString(16).padStart(2, '0')).join('');
      out.push(
        `gsave ${num(img.x)} ${num(img.y)} translate ${num(img.w)} ${num(img.h)} scale`,
        '/DeviceRGB setcolorspace',
        `<< /ImageType 1 /Width ${img.pw} /Height ${img.ph} /BitsPerComponent 8 /Decode [0 1 0 1 0 1]`,
        `/ImageMatrix [${img.pw} 0 0 ${img.ph} 0 0] /DataSource currentfile /ASCIIHexDecode filter${packed ? ' /FlateDecode filter' : ''} >> image`,
        `${hex.replace(/.{120}/g, '$&\n')}>`,
        'grestore'
      );
    }
    out.push('grestore end', '%%EOF', '');
    return new Blob([out.join('\n')], { type: 'application/postscript' });
  }

  // ---------- Preview ----------
  // The paper has the color of the background; a transparent one is a checkerboard,
  // dark for light codes and light for dark codes, so that the code can be seen
  const isDark = (hex) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return 0.299 * r + 0.587 * g + 0.114 * b < 110;
  };

  function showCode(svg) {
    const transparent = cfg.transparent && cfg.ftype !== 'jpg';
    // The paper comes out only for the first code, later changes are shown in place
    const first = svg && !previewQREl.firstChild;
    if (first || !svg) previewQREl.classList.toggle('print', !!svg);
    previewQREl.classList.remove('stale');
    previewQREl.classList.toggle('checker', transparent);
    previewQREl.classList.toggle('light', isDark(cfg.qrColor));
    previewQREl.style.backgroundColor = transparent ? '' : cfg.bgColor;
    previewQREl.replaceChildren(...(svg ? [svg] : []));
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

  function generateQR() {
    const id = ++job;
    const text = (dataEl.value || '').trim();
    const main = mainEl;

    if (!text) {
      lastQR = null;
      clearError();
      setActionsEnabled(false);
      clearTimeout(generateTimeout);
      showCode(null);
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
        return;
      }
      clearError();
      lastQR = qr;

      const transparent = cfg.transparent && cfg.ftype !== 'jpg';
      const svg = renderSVG(qr, { transparent });
      showCode(svg.cloneNode(true));

      const fmt = cfg.ftype;
      let url;
      if (fmt === 'svg') {
        url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)], { type: 'image/svg+xml' }));
      } else if (VECTOR.includes(fmt)) {
        const drawing = vectorDrawing(qr, { transparent });
        url = URL.createObjectURL(await (fmt === 'pdf' ? toPDF(drawing) : toEPS(drawing)));
      } else {
        url = await toBlobUrl(renderCanvas(qr, cfg.resolution, { transparent }), fmt === 'jpg' ? 'image/jpeg' : 'image/png');
      }
      if (id !== job) {
        URL.revokeObjectURL(url);
        return;
      }
      lastUrl = url;
      lastFmt = fmt;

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
    const size = VECTOR.includes(cfg.ftype) ? 1024 : cfg.resolution;
    const blobPromise = new Promise((resolve, reject) => {
      renderCanvas(qr, size, { transparent: cfg.transparent }).toBlob(
        (b) => (b ? resolve(b) : reject(new Error('no blob'))),
        'image/png'
      );
    });
    try {
      await navigator.clipboard.write([new ClipboardItem({ 'image/png': blobPromise })]);
      flash('Image copied', true);
      copyBtn.classList.add('copied');
      clearTimeout(copiedTimeout);
      copiedTimeout = setTimeout(() => copyBtn.classList.remove('copied'), 2000);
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
  generateQR();
  // Ready to type; on a touch screen this would open the keyboard
  if (!dataEl.value && matchMedia('(hover: hover)').matches) dataEl.focus({ preventScroll: true });
})();
