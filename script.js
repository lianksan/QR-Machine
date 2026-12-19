(() => {
  // ---------- Elements ----------
  const $ = (s) => document.querySelector(s);
  const dataEl = $('#data');
  const dlBtn = $('#dlBtn');
  const dlSplit = $('#dlSplit');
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
  const aspectChips = $('#aspectChips');
  const barNoteEl = $('#barNote');
  const barNoteTextEl = $('#barNoteText');
  const barCountEl = $('#barCount');
  const logoInput = $('#logoInput');
  const logoBtn = $('#logoBtn');
  const logoRemove = $('#logoRemove');
  const logoCard = $('#logoCard');
  const logoName = $('#logoName');
  const logoPreview = $('#logoPreview');
  const contentTag = $('#contentTag');
  const logoTag = $('#logoTag');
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
  // digits: length of a number with its check digit; max: the most characters the field takes
  const BFORMATS = {
    code128: { name: 'Code 128', lib: 'CODE128', max: 80, sample: 'Text or number', hint: 'Latin letters, digits and basic symbols' },
    gs1: { name: 'GS1-128', lib: 'CODE128', max: 48, sample: '(01)09501101530003(10)A1', hint: 'Latin letters, digits and brackets' },
    code39: { name: 'Code 39', lib: 'CODE39', max: 40, sample: 'ABC-123', hint: 'ABC, 123, -.$/+% and space' },
    itf14: { name: 'ITF-14', lib: 'ITF14', digits: 14, max: 14, sample: '0950110153000' },
    ean13: { name: 'EAN-13', lib: 'EAN13', digits: 13, max: 13, sample: '590123412345' },
    ean8: { name: 'EAN-8', lib: 'EAN8', digits: 8, max: 8, sample: '9638507' },
    upca: { name: 'UPC-A', lib: 'UPC', digits: 12, max: 12, sample: '04210000526' },
    upce: { name: 'UPC-E', lib: 'UPCE', max: 12, sample: '425261' },
  };
  // Width to height of the whole barcode picture
  const ASPECTS = ['1:1', '4:3', '3:2', '2:1', '3:1', '4:1'];
  // Margin choices differ per mode: QR counts modules, a barcode needs a wider quiet zone
  const MARGINS = [0, 1, 2, 3, 4];
  const BMARGINS = [0, 5, 10, 20];
  // Caption under the bars: font size in modules, 0 is no caption
  const CAPTIONS = { no: 0, s: 9, m: 12, l: 16 };

  const DEFAULTS = {
    mode: 'qr',
    bformat: 'code128',
    bmargin: 10,
    aspect: '3:2',
    btext: 'm',
    pattern: 'squares',
    markers: 'square',
    ftype: 'png',
    qrColor: '#000000',
    bgColor: '#FFFFFF',
    resolution: 512,
    margin: 2,
    qrAlpha: 1, // opacity of the colors, 0 is transparent
    bgAlpha: 1,
  };
  const cfg = { ...DEFAULTS };

  const styleOf = () => (cfg.pattern === 'squares' ? 'squares' : 'dots');
  const connectOf = () => (cfg.pattern === 'dots-h' ? 'h' : cfg.pattern === 'dots-v' ? 'v' : 'none');

  let logo = null; // { img, url }
  let lastQR = null;
  let lastUrl = null;
  let lastFmt = null;
  let generateTimeout = null;
  let ready = false; // the file is made from what is on the page now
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

  // A dimmed block also takes no focus
  function dim(el, on, cls = 'disabled-content') {
    el.classList.toggle(cls, on);
    el.inert = on;
  }

  function selectChip(group, btn) {
    group.querySelectorAll('button').forEach((b) => {
      const on = b === btn;
      b.classList.toggle('active', on);
      b.setAttribute(b.hasAttribute('aria-checked') ? 'aria-checked' : 'aria-selected', String(on));
    });
  }

  function flash(msg, quiet = false) {
    statusEl.textContent = msg;
    statusEl.classList.toggle('quiet', quiet);
    clearTimeout(statusTimeout);
    statusTimeout = setTimeout(() => { statusEl.textContent = ''; }, 2500);
  }

  // An orange outline around a block with a tab on top of it. With a time it goes away by itself
  const TAG_MS = 4000;
  const tagTimers = new Map();

  function hideTag(tag) {
    clearTimeout(tagTimers.get(tag));
    tagTimers.delete(tag);
    tag.textContent = '';
    tag.classList.add('hidden');
    tag.parentElement.classList.remove('alert');
  }

  function showTag(tag, msg, ms = 0) {
    hideTag(tag);
    tag.textContent = msg;
    tag.classList.remove('hidden');
    tag.parentElement.classList.add('alert');
    if (ms) tagTimers.set(tag, setTimeout(() => hideTag(tag), ms));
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
    if (ASPECTS.includes(raw.aspect)) out.aspect = raw.aspect;
    if (typeof raw.btext === 'boolean') out.btext = raw.btext ? 'm' : 'no'; // older saved states
    else if (Object.keys(CAPTIONS).includes(raw.btext)) out.btext = raw.btext;
    if (MARKERS.includes(raw.markers)) out.markers = raw.markers;
    if (FORMATS.includes(raw.ftype)) out.ftype = raw.ftype;
    if (typeof raw.qrColor === 'string' && isValidHex(raw.qrColor)) out.qrColor = raw.qrColor.toUpperCase();
    if (typeof raw.bgColor === 'string' && isValidHex(raw.bgColor)) out.bgColor = raw.bgColor.toUpperCase();
    if (SIZES.includes(Number(raw.resolution))) out.resolution = Number(raw.resolution);
    if (MARGINS.includes(Number(raw.margin))) out.margin = Number(raw.margin);
    for (const k of ['qrAlpha', 'bgAlpha']) if (typeof raw[k] === 'number' && raw[k] >= 0 && raw[k] <= 1) out[k] = raw[k];
    if (raw.transparent === true) out.bgAlpha = 0; // older saved states and links
    return out;
  }

  function snapshot() {
    return {
      mode: cfg.mode,
      bformat: cfg.bformat,
      bmargin: cfg.bmargin,
      btext: cfg.btext,
      aspect: cfg.aspect,
      pattern: cfg.pattern,
      markers: cfg.markers,
      ftype: cfg.ftype,
      qrColor: cfg.qrColor,
      bgColor: cfg.bgColor,
      resolution: cfg.resolution,
      margin: cfg.margin,
      qrAlpha: cfg.qrAlpha,
      bgAlpha: cfg.bgAlpha,
    };
  }

  // ---------- Colors ----------
  // Both colors work the same: a picker with opacity and a hex field. The field takes #RRGGBB or
  // #RRGGBBAA, an empty one means transparent
  const COLORS = {
    qr: { picker: colorEl, field: colorHexEl, color: 'qrColor', alpha: 'qrAlpha' },
    bg: { picker: bgColorEl, field: bgColorHexEl, color: 'bgColor', alpha: 'bgAlpha' },
  };

  const alphaHex = (alpha) => Math.round(alpha * 255).toString(16).padStart(2, '0').toUpperCase();
  const colorText = (hex, alpha) => (alpha === 0 ? '' : alpha === 1 ? hex : hex + alphaHex(alpha));

  // "#FF8000" or "#FF800080" to a color and its opacity, null for anything else
  function parseHex(val) {
    const hex = normalizeHex(val.trim()).toUpperCase();
    if (isValidHex(hex)) return { hex, alpha: 1 };
    if (/^#[0-9A-F]{8}$/.test(hex)) return { hex: hex.slice(0, 7), alpha: Math.round((parseInt(hex.slice(7), 16) / 255) * 100) / 100 };
    return null;
  }

  // Short colors: A is AAAAAA, AB is ABABAB, AB3 is AABB33, a fourth digit is the opacity
  function expandHex(val) {
    const short = val.trim().replace('#', '');
    if (!/^[0-9A-F]{1,4}$/i.test(short)) return null;
    return parseHex(short.length < 3 ? short.repeat(6 / short.length) : short.replace(/./g, '$&$&'));
  }

  // With the alpha attribute Safari gives "color(srgb 1 0.5 0 / 0)", other browsers "#ff8000".
  // Without it a transparent color would come as black.
  function parsePicked(value) {
    if (isValidHex(value)) return { hex: value.toUpperCase(), alpha: 1 };
    const [r, g, b, alpha = 1] = (value.replace('srgb', '').match(/[\d.]+(e-?\d+)?/gi) || [0, 0, 0]).map(Number);
    const hex = '#' + [r, g, b].map((v) => Math.round(Math.min(1, v) * 255).toString(16).padStart(2, '0')).join('').toUpperCase();
    return { hex, alpha: Math.round(alpha * 100) / 100 };
  }

  function setColor(side, hex, alpha, { text = true, picker = true } = {}) {
    const s = COLORS[side];
    cfg[s.color] = hex;
    cfg[s.alpha] = alpha;
    const card = s.picker.closest('.color-card');
    card.classList.toggle('see-through', alpha < 1);
    card.style.setProperty('--swatch', hex + alphaHex(alpha));
    if (text) s.field.value = colorText(hex, alpha);
    if (!picker) return;
    s.picker.value = hex;
    if (alpha === 0 || alpha === 1) return;
    // Browsers without opacity in the picker turn this into black
    s.picker.value = `color(srgb ${[1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).join(' ')} / ${alpha})`;
    if (parsePicked(s.picker.value).hex !== hex) s.picker.value = hex;
  }

  for (const side of Object.keys(COLORS)) {
    const s = COLORS[side];
    s.picker.addEventListener('input', () => {
      const { hex, alpha } = parsePicked(s.picker.value);
      // The picker itself is not touched here: that would move its opacity slider back
      setColor(side, alpha > 0 ? hex : cfg[s.color], alpha, { picker: false });
      generateQR();
    });
    s.field.addEventListener('input', () => {
      const typed = s.field.value.trim() === '' ? { hex: cfg[s.color], alpha: 0 } : parseHex(s.field.value);
      if (!typed) return;
      setColor(side, typed.hex, typed.alpha, { text: false });
      generateQR();
    });
    // Leaving the field or Enter: a short color is completed, anything else goes back to the last good one
    const finish = () => {
      const typed = expandHex(s.field.value);
      if (!typed) {
        s.field.value = colorText(cfg[s.color], cfg[s.alpha]);
        return;
      }
      setColor(side, typed.hex, typed.alpha);
      generateQR();
    };
    s.field.addEventListener('blur', finish);
    s.field.addEventListener('keydown', (e) => { if (e.key === 'Enter') finish(); });
  }

  $('#swapColors').addEventListener('click', () => {
    const { qrColor, qrAlpha, bgColor, bgAlpha } = cfg;
    setColor('qr', bgColor, bgAlpha);
    setColor('bg', qrColor, qrAlpha);
    generateQR();
  });

  const overColor = (hex, alpha, back) => '#' + [1, 3, 5].map((i) => {
    const b = parseInt(back.slice(i, i + 2), 16);
    return Math.round(b + (parseInt(hex.slice(i, i + 2), 16) - b) * alpha).toString(16).padStart(2, '0');
  }).join('').toUpperCase();

  // Contrast of two colors, from 1 to 21 (WCAG)
  function contrast(a, b) {
    const light = (hex) => [0.2126, 0.7152, 0.0722].reduce((sum, k, i) => {
      const v = parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16) / 255;
      return sum + k * (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    }, 0.05);
    const [x, y] = [light(a), light(b)];
    return Math.max(x, y) / Math.min(x, y);
  }

  // The colors as they go to the file. JPG has no transparency and EPS has no partial one, so there
  // the colors lie on white or black, whichever makes the code stand out more
  function paintFor(ftype) {
    const p = { bg: cfg.bgColor, bgA: cfg.bgAlpha, ink: cfg.qrColor, inkA: cfg.qrAlpha };
    if (ftype !== 'jpg' && ftype !== 'eps') return p;
    const [white, black] = ['#FFFFFF', '#000000'].map((back) => ({
      bg: overColor(p.bg, p.bgA, back),
      bgA: ftype === 'eps' && p.bgA === 0 ? 0 : 1,
      ink: overColor(p.ink, p.inkA, back),
      inkA: 1,
    }));
    return contrast(black.ink, black.bg) > contrast(white.ink, white.bg) ? black : white;
  }

  // The pattern can not be told from the background: both color blocks get an orange outline
  function checkColors(on = true) {
    const p = paintFor(cfg.ftype);
    const lost = on && ((cfg.qrAlpha === 0 && cfg.bgAlpha === 0) || (p.ink === p.bg && p.inkA === p.bgA));
    for (const { picker, field } of Object.values(COLORS)) {
      picker.closest('.color-card').classList.toggle('alert', lost);
      if (lost && !field.hasAttribute('aria-invalid')) flash('The pattern and the background look the same', true); // for screen readers
      field.toggleAttribute('aria-invalid', lost);
    }
    return !lost;
  }

  // ---------- Keyboard ----------
  // Safari skips buttons and links on Tab unless they have a tabindex of their own.
  // Dimmed blocks are inert, see dim(), so the focus never gets there
  document.querySelectorAll('button, a[href], input:not([hidden]), textarea').forEach((el) => { el.tabIndex = 0; });

  // Arrows move the focus inside a group of buttons, Enter or Space picks
  mainEl.addEventListener('keydown', (e) => {
    const step = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -1, ArrowDown: 1, Home: -Infinity, End: Infinity }[e.key];
    const group = e.target.closest('[role="radiogroup"], [role="tablist"], .mode-row');
    if (!step || !group || e.metaKey || e.ctrlKey || e.altKey || e.shiftKey) return;
    e.preventDefault();
    const list = [...group.querySelectorAll('button')];
    const now = list.indexOf(e.target.closest('button'));
    const inRow = list.filter((b) => b.offsetTop === list[0].offsetTop).length;
    // With several rows up and down go to the button above or below
    const far = inRow < list.length && /Up|Down/.test(e.key);
    const next = far ? now + step * inRow : Math.max(0, Math.min(list.length - 1, now + step));
    list[next]?.focus();
  });

  // ---------- Option controls ----------
  function applyFormat(ftype, resolution) {
    cfg.ftype = ftype;
    selectChip(typeChips, typeChips.querySelector(`button[data-type="${ftype}"]`));
    if (!VECTOR.includes(ftype)) cfg.resolution = resolution;
    dim(resolutionChips, VECTOR.includes(ftype), 'disabled');
    selectChip(resolutionChips, resolutionChips.querySelector(`button[data-size="${cfg.resolution}"]`));
    for (const el of [colorHexEl, bgColorHexEl]) el.title = ftype === 'jpg' ? 'JPG has no transparency: white or black is put under the color' : 'Empty is transparent, two more digits at the end set the opacity: #FF000080';
  }

  // Push the whole config into the controls
  function syncUI() {
    applyMode(cfg.mode);
    selectChip(bformatChips, bformatChips.querySelector(`button[data-bformat="${cfg.bformat}"]`));
    selectChip(aspectChips, aspectChips.querySelector(`button[data-aspect="${cfg.aspect}"]`));
    selectChip(textToggle, textToggle.querySelector(`button[data-btext="${cfg.btext}"]`));
    selectChip(styleTabs, styleTabs.querySelector(`button[data-pattern="${cfg.pattern}"]`));
    selectChip(markerChips, markerChips.querySelector(`button[data-marker="${cfg.markers}"]`));
    setColor('qr', cfg.qrColor, cfg.qrAlpha);
    setColor('bg', cfg.bgColor, cfg.bgAlpha);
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
      b.tabIndex = 0;
      b.dataset.margin = String(v);
      b.setAttribute('role', 'radio');
      b.setAttribute('aria-checked', 'false');
      b.textContent = v || '-';
      if (!v) b.setAttribute('aria-label', 'No margin');
      marginChips.appendChild(b);
    });
    selectChip(marginChips, marginChips.querySelector(`button[data-margin="${activeMargin()}"]`));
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
    fillContent();
    generateQR();
  });

  aspectChips.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-aspect]');
    if (!btn) return;
    selectChip(aspectChips, btn);
    cfg.aspect = btn.dataset.aspect;
    generateQR();
  });

  textToggle.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-btext]');
    if (!btn) return;
    selectChip(textToggle, btn);
    cfg.btext = btn.dataset.btext;
    generateQR();
  });

  // QR code or barcode
  function applyMode(mode) {
    cfg.mode = mode;
    const bar = mode === 'bar';
    mainEl.dataset.mode = mode;
    modeBtns[0].setAttribute('aria-pressed', String(!bar));
    modeBtns[1].setAttribute('aria-pressed', String(bar));
    renderMarginChips();
    fillContent();
  }

  function setMode(mode) {
    if (mode === cfg.mode) return;
    applyMode(mode);
    generateQR();
  }

  modeBtns.forEach((b) => b.addEventListener('click', () => setMode(b.dataset.mode)));

  typeChips.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-type]');
    if (!btn) return;
    applyFormat(btn.dataset.type, cfg.resolution);
    generateQR(false);
  });

  resolutionChips.addEventListener('click', (e) => {
    const btn = e.target.closest('button[data-size]');
    if (!btn) return;
    selectChip(resolutionChips, btn);
    cfg.resolution = parseInt(btn.dataset.size, 10);
    generateQR(false);
  });

  // ---------- Content ----------
  // QR and barcode keep their own texts. A barcode field takes only what its format can hold;
  // its text is kept with the format it was typed for, so switching formats loses nothing.
  // A number of a fixed length is typed into a line of digit places, a text into a field
  const barEl = $('#barData');
  let qrText = '';
  // Each barcode format keeps a text of its own, also between visits
  const LS_BAR_TEXTS = 'qrm.barTexts';
  const barTexts = {};
  function setBarText(text) {
    barTexts[cfg.bformat] = text;
    try {
      localStorage.setItem(LS_BAR_TEXTS, JSON.stringify(barTexts));
    } catch (e) { /* storage unavailable or full */ }
  }
  const contentFormat = () => (cfg.mode === 'bar' ? cfg.bformat : null);
  const isNumber = (format) => !!BFORMATS[format].digits || format === 'upce';
  // Places for all digits but the check digit (and the 0 in front of UPC-E)
  const cellCount = (format) => (format === 'upce' ? 6 : BFORMATS[format].digits ? BFORMATS[format].digits - 1 : 0);
  const digitsEl = $('#barDigits');
  const digitsInput = $('#digitsInput');
  const slotsEl = $('#digitSlots');

  // Drops the characters the format does not have
  function cleanContent(text, format) {
    if (!format) return text;
    if (isNumber(format)) return text.replace(/\D/g, '');
    if (format === 'code39') return text.toUpperCase().replace(/\s/g, ' ').replace(/[^0-9A-Z\-. $/+%]/g, '');
    return text.replace(/\s/g, ' ').replace(/[^ -~]/g, '');
  }

  // Bytes in the largest QR code; with a logo it has the highest error correction
  const QR_MAX = 2953;
  const QR_MAX_LOGO = 1273;

  // Does the text fit into one code
  function holds(text, format) {
    if (!format) return new TextEncoder().encode(text).length <= (logo ? QR_MAX_LOGO : QR_MAX);
    const { max } = BFORMATS[format];
    if (format !== 'gs1') return text.length <= max;
    return text.length <= 2 * max && (!text || gs1Fields(text).code.replaceAll(FNC1, '').length <= max);
  }

  // The longest start of the text that fits together with the tail. The first `from` characters fit
  function longestHead(head, tail, format, from = 0) {
    let [lo, hi] = [from, head.length];
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2);
      if (holds(head.slice(0, mid) + tail, format)) lo = mid;
      else hi = mid - 1;
    }
    return head.slice(0, lo).replace(/[\uD800-\uDBFF]$/, ''); // no half of an emoji
  }

  const limitContent = (text, format) => longestHead(cleanContent(text, format), '', format);

  // The kept barcode text of the current format
  const carryContent = () => barTexts[cfg.bformat] || '';

  // Digits for the places: a whole number fills them all, a part stays as it is
  function cellDigits(text, format) {
    const n = cellCount(format);
    text = text.replace(/\D/g, '');
    if (text.length < n) return text;
    const { code } = fitBarcode(text, format);
    return format === 'upce' ? code.slice(1, 7) : code.slice(0, -1);
  }

  // The text that goes into the code: a number counts only when all its places are filled
  function contentText() {
    if (cfg.mode === 'qr') return dataEl.value.trim();
    const n = cellCount(cfg.bformat);
    if (!n) return barEl.value.trim();
    const body = digitsInput.value;
    return body.length === n ? body : '';
  }

  const fullCode = (body) => fitBarcode(body, cfg.bformat).code;

  function fillContent() {
    if (cfg.mode !== 'bar') return;
    const format = cfg.bformat;
    const n = cellCount(format);
    const text = carryContent();
    barEl.classList.toggle('hidden', !!n);
    digitsEl.classList.toggle('hidden', !n);
    if (n) {
      digitsInput.value = cellDigits(text, format);
      renderSlots();
      return;
    }
    if (barEl.value !== text) barEl.value = text;
    barEl.placeholder = BFORMATS[format].sample;
    fitBarHeight();
  }

  // One line, and the field grows when the text wraps
  function fitBarHeight() {
    barEl.style.height = '';
    const h = barEl.scrollHeight;
    if (h) barEl.style.height = `${h}px`; // 0 while the field is hidden
  }
  window.addEventListener('resize', fitBarHeight);
  // A barcode has one line: Enter makes no new one
  barEl.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });

  // Typing into the QR field or the barcode line
  function typeContent() {
    const qr = cfg.mode === 'qr';
    const el = qr ? dataEl : barEl;
    const format = contentFormat();
    const typed = el.value;
    const before = qr ? qrText : carryContent(); // what the field had
    let head = cleanContent(typed.slice(0, el.selectionStart), format);
    let tail = cleanContent(typed.slice(el.selectionStart), format);
    // Over the limit only the new part is cut, the rest of the text stays. A text that is already
    // too long (a logo takes space) can still be shortened
    const full = !holds(head + tail, format) && (holds(before, format) || head.length + tail.length > before.length);
    if (full) {
      let same = 0;
      const most = Math.min(head.length, before.length - tail.length);
      while (same < most && head[same] === before[same]) same++;
      if (holds(head.slice(0, same) + tail, format)) head = longestHead(head, tail, format, same);
      else [head, tail] = [before, ''];
      showTag(contentTag, 'Symbols limit reached', TAG_MS);
    } else hideTag(contentTag);
    const text = head + tail;
    if (text !== typed) {
      el.value = text;
      el.setSelectionRange(head.length, head.length);
    }
    if (qr) qrText = text;
    else {
      setBarText(text);
      fitBarHeight();
    }
    if (text !== before || !full) generateQR();
  }

  // While a letter is being composed (accents, hieroglyphs) the field is left alone
  [dataEl, barEl].forEach((el) => {
    el.addEventListener('input', (e) => { if (!e.isComposing) typeContent(); });
    el.addEventListener('compositionend', typeContent);
  });

  // ---------- Digit line ----------
  // Each place is a digit wide with half a gap on both sides, so the caret stands between digits.
  // The typed text itself is not seen: the digits are drawn on their places, and the field under
  // them only takes the typing, the caret and the selection. Both wrap after the same count of places
  const PLACE_GAP = 0.4; // of the font size
  let place = 0; // px

  function measurePlace() {
    const probe = document.createElement('span');
    probe.className = 'slot-probe';
    probe.textContent = '0123456789';
    digitsEl.append(probe);
    const w = probe.getBoundingClientRect().width / 10;
    probe.remove();
    if (w) place = w + PLACE_GAP * parseFloat(getComputedStyle(digitsEl).fontSize);
  }

  // The field is as wide as the row; its places take more lines when the row is too narrow for them
  function layoutDigits() {
    if (digitsEl.classList.contains('hidden')) return;
    if (!place) measurePlace();
    if (!place) return;
    const fixed = cfg.bformat === 'upce' ? 1 : 0;
    const total = fixed + cellCount(cfg.bformat) + 1;
    const pad = 20;
    const room = digitsEl.clientWidth - 2 * pad;
    const perLine = Math.max(1, Math.min(total, Math.floor(room / place)));
    const lines = Math.ceil(total / perLine);
    const width = perLine * place;
    digitsEl.style.setProperty('--place', `${place}px`);
    slotsEl.style.width = `${width}px`;
    digitsInput.style.width = `${width + 0.5}px`; // the half pixel keeps a full line from wrapping early
    digitsInput.style.height = `${lines * 20}px`;
    digitsInput.style.textIndent = `${fixed * place}px`; // the 0 of UPC-E stands before the typed digits
  }

  function renderSlots() {
    const format = cfg.bformat;
    const n = cellCount(format);
    const typed = digitsInput.value;
    const body = contentText();
    const slot = (cls, text = '') => {
      const s = document.createElement('span');
      s.className = `slot ${cls}`;
      s.textContent = text;
      return s;
    };
    const slots = [];
    if (format === 'upce') slots.push(slot('fixed', '0'));
    for (let i = 0; i < n; i++) slots.push(typed[i] ? slot('digit', typed[i]) : slot('empty'));
    slots.push(slot('check', body ? fullCode(body).slice(-1) : 'X'));
    slotsEl.replaceChildren(...slots);
    layoutDigits();
  }

  digitsInput.addEventListener('input', () => {
    const n = cellCount(cfg.bformat);
    const caret = digitsInput.value.slice(0, digitsInput.selectionStart).replace(/\D/g, '').length;
    let digits = digitsInput.value.replace(/\D/g, '');
    if (digits.length > n) {
      if (cfg.bformat === 'upce' && [8, 11, 12].includes(digits.length)) {
        // A whole UPC-E or a UPC-A that has one is turned into its six digits
        const r = fitBarcode(digits, 'upce');
        if (r.cut) showTag(contentTag, 'Symbols limit reached', TAG_MS);
        digits = r.code.slice(1, 7);
      } else if (digits.length === n + 1) {
        // A whole number with its check digit: the right check digit is taken quietly, a wrong one is cut off
        if (fullCode(digits.slice(0, n)).slice(-1) !== digits[n]) showTag(contentTag, 'Symbols limit reached', TAG_MS);
        digits = digits.slice(0, n);
      } else {
        showTag(contentTag, 'Symbols limit reached', TAG_MS);
        digits = digits.slice(0, n);
      }
    }
    if (digits !== digitsInput.value) {
      digitsInput.value = digits;
      const at = Math.min(caret, digits.length);
      digitsInput.setSelectionRange(at, at);
    }
    setBarText(digits.length === n ? fullCode(digits) : digits);
    renderSlots();
    generateQR();
  });

  // A number has one line: Enter makes no new one
  digitsInput.addEventListener('keydown', (e) => { if (e.key === 'Enter') e.preventDefault(); });
  // A click on the box beside the places goes to the end of the digits
  digitsEl.addEventListener('mousedown', (e) => {
    if (e.target === digitsInput) return;
    e.preventDefault();
    digitsInput.focus();
    digitsInput.setSelectionRange(digitsInput.value.length, digitsInput.value.length);
  });
  window.addEventListener('resize', layoutDigits);
  // The digit width is right only once the font is in
  document.fonts?.ready.then(() => { place = 0; layoutDigits(); });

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
  $('#logoReplace').addEventListener('click', () => logoInput.click());

  function logoError(msg) {
    logoInput.value = ''; // the same file can be picked again
    showTag(logoTag, `Error: ${msg}`, TAG_MS);
  }

  logoInput.addEventListener('change', () => {
    const file = logoInput.files && logoInput.files[0];
    if (!file) return;
    hideTag(logoTag);
    if (!/^image\/(png|jpeg|svg\+xml)$/.test(file.type)) {
      logoError('use PNG, JPG or SVG');
      return;
    }
    if (file.size > LOGO_MAX_BYTES) {
      logoError('larger than 2 MB');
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
      img.onerror = () => logoError('can not read it');
      img.src = reader.result;
    };
    reader.onerror = () => logoError('can not read it');
    reader.readAsDataURL(file);
  });

  logoRemove.addEventListener('click', () => {
    logo = null;
    logoInput.value = '';
    hideTag(logoTag);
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
  // With `snap` the edges of squares and markers stand on whole pixels, so a module of 13.8px stays sharp
  function buildShapes(qr, cell, off, snap = false) {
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
    const exact = (v) => off + v * cell;
    const pixel = snap ? (v) => Math.round(exact(v)) : exact;

    // A run of `len` modules starting at (r, c), laid out along `axis`
    function emit(r, c, len, axis) {
      const horizontal = axis === 'h';
      const at = dots ? exact : pixel;
      const x = at(c);
      const y = at(r);
      const w = at(c + (horizontal ? len : 1)) - x;
      const h = at(r + (horizontal ? 1 : len)) - y;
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
      const box = (inset, radius) => {
        const [x, y] = [pixel(fc + inset), pixel(fr + inset)];
        return rrPath(x, y, pixel(fc + 7 - inset) - x, pixel(fr + 7 - inset) - y, radius * cell);
      };
      shapes.push({ t: 'path', evenodd: true, d: box(0, ro) + box(1, ri) });
      shapes.push({ t: 'path', d: box(2, rc) });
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
  // p is the paint: background and pattern (ink) colors with their opacity, see paintFor().
  // A see-through pattern is cut out of the background, so what lies under the picture shows in it

  function composeSVG(svg, mk, p, w, h, inks) {
    const ink = mk('g', { fill: p.ink });
    ink.append(...inks);
    if (p.bgA > 0) {
      const bg = mk('rect', { fill: p.bg, width: w, height: h });
      if (p.bgA < 1) bg.setAttribute('fill-opacity', p.bgA);
      svg.appendChild(bg);
      if (p.inkA < 1) {
        bg.setAttribute('mask', 'url(#holes)');
        // Wider than the picture, like the background in showCode(). Not in %: Finder does not get it
        const all = { x: -0.2 * w, y: -0.2 * h, width: 1.4 * w, height: 1.4 * h };
        const mask = mk('mask', { id: 'holes', maskUnits: 'userSpaceOnUse', ...all });
        const shape = ink.cloneNode(true);
        shape.setAttribute('fill', '#000');
        mask.append(mk('rect', { fill: '#fff', ...all }), shape);
        svg.appendChild(mask);
      }
    }
    if (p.inkA === 0) return;
    if (p.inkA < 1) ink.setAttribute('opacity', p.inkA);
    svg.appendChild(ink);
  }

  function composeCanvas(c, p, drawInk) {
    const ctx = c.getContext('2d');
    if (p.bgA > 0) {
      ctx.globalAlpha = p.bgA;
      ctx.fillStyle = p.bg;
      ctx.fillRect(0, 0, c.width, c.height);
      ctx.globalAlpha = 1;
    }
    if (p.inkA === 1) {
      ctx.fillStyle = p.ink;
      drawInk(ctx);
      return ctx;
    }
    const layer = document.createElement('canvas');
    layer.width = c.width;
    layer.height = c.height;
    const inkCtx = layer.getContext('2d');
    inkCtx.fillStyle = p.ink;
    drawInk(inkCtx);
    ctx.globalCompositeOperation = 'destination-out';
    ctx.drawImage(layer, 0, 0);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = p.inkA;
    ctx.drawImage(layer, 0, 0);
    ctx.globalAlpha = 1;
    return ctx;
  }

  function renderQrSVG(qr, p) {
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

    const g = mk('g', {});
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
    composeSVG(svg, mk, p, size, size, [...g.childNodes]);

    const box = logoBox(n, cell, off);
    if (box) {
      const image = mk('image', { x: box.x, y: box.y, width: box.w, height: box.h, href: logo.url });
      image.setAttributeNS(xlink, 'xlink:href', logo.url);
      svg.appendChild(image);
    }
    return svg;
  }

  function renderQrCanvas(qr, targetSize, p) {
    const n = qr.getModuleCount();
    const quiet = cfg.margin;
    const cell = targetSize / (n + 2 * quiet);
    const c = document.createElement('canvas');
    c.width = targetSize;
    c.height = targetSize;
    const off = cell * quiet;
    const ctx = composeCanvas(c, p, (ctx) => {
      for (const s of buildShapes(qr, cell, off, true)) {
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
    });

    const box = logoBox(n, cell, off);
    if (box) ctx.drawImage(logo.img, box.x, box.y, box.w, box.h);
    return c;
  }

  // ---------- Barcode ----------
  const BAR_FONT = '"Inter", Arial, Helvetica, sans-serif';

  // Any text goes into any format: what does not fit is dropped, missing digits are added.
  // Each function returns { code, shown, cut }: the value for the library, the same for people,
  // and whether a part of the text was lost. No code means that nothing fits.

  // Check digit of EAN, UPC and ITF-14
  function checkDigit(body) {
    const sum = [...body].reverse().reduce((s, d, i) => s + d * (i % 2 ? 1 : 3), 0);
    return String((10 - (sum % 10)) % 10);
  }

  // A number of a fixed length with the check digit at the end
  function fixedNumber(digits, length) {
    let d = digits;
    while (d.length > length && d[0] === '0') d = d.slice(1);
    // A whole EAN or UPC number already has its check digit: a longer one just starts with zeros
    if (length >= 14 && [8, 12, 13].includes(d.length) && checkDigit(d.slice(0, -1)) === d.slice(-1)) d = d.padStart(length, '0');
    const body = d.slice(0, length - 1).padStart(length - 1, '0');
    const code = body + checkDigit(body);
    return { code, shown: code, cut: d.length > length };
  }

  // UPC-E is a UPC-A with its zeros left out: six digits stand for ten
  function upceToUpca(six) {
    const [a, b, c, d, e, last] = six;
    if (last < '3') return `${a}${b}${last}0000${c}${d}${e}`;
    if (last === '3') return `${a}${b}${c}00000${d}${e}`;
    if (last === '4') return `${a}${b}${c}${d}00000${e}`;
    return `${a}${b}${c}${d}${e}0000${last}`;
  }

  function upceNumber(digits) {
    let system = '0';
    let six = '';
    let cut = false;
    if (digits.length === 11 || digits.length === 12) {
      const m = digits.slice(1, 11);
      const tail = m.slice(7);
      six = [m.slice(0, 2) + tail + m[2], m.slice(0, 3) + m.slice(8) + '3', m.slice(0, 4) + m[9] + '4', m.slice(0, 5) + m[9]]
        .find((s) => digits[0] < '2' && upceToUpca(s) === m) || '';
      if (six) system = digits[0];
    } else if ((digits.length === 7 || digits.length === 8) && digits[0] < '2') {
      system = digits[0];
      six = digits.slice(1, 7);
    }
    if (!six) {
      six = digits.slice(0, 6).padStart(6, '0');
      cut = digits.length > 6;
    }
    const code = system + six + checkDigit(system + upceToUpca(six));
    return { code, shown: code, cut };
  }

  // GS1-128 is a Code 128 with marked fields. A field of a free length needs a separator after it
  const FNC1 = '\xCF';
  const GS1_FIXED = /^(0[0-4]|1[1-9]|20|3[1-6]|41)/;

  function gs1Fields(ascii) {
    let fields = [...ascii.matchAll(/\((\d{2,4})\)([^(]+)/g)].map((m) => [m[1], m[2].trim()]).filter((f) => f[1]);
    let cut = false;
    if (fields.length) {
      fields = fields.map(([id, value]) => {
        const length = { '00': 18, '01': 14, '02': 14 }[id];
        if (!length) return [id, value];
        const number = fixedNumber(value.replace(/\D/g, ''), length);
        cut = cut || number.cut;
        return [id, number.code];
      });
      cut = cut || !ascii.startsWith('(');
    } else if (/^\d{8,14}$/.test(ascii)) {
      fields = [['01', fixedNumber(ascii, 14).code]]; // a product number
    } else {
      fields = [['91', ascii]]; // free text
    }
    return {
      code: FNC1 + fields.map(([id, value], i) => id + value + (i < fields.length - 1 && !GS1_FIXED.test(id) ? FNC1 : '')).join(''),
      shown: fields.map(([id, value]) => `(${id})${value}`).join(''),
      cut,
    };
  }

  function fitBarcode(text, format) {
    const ascii = text.replace(/\s+/g, ' ').replace(/[^ -~]/g, '').trim();
    const digits = text.replace(/\D/g, '');
    const lost = /[^\d\s-]/.test(text); // spaces and hyphens inside a number are fine
    if (format === 'code128') return { code: ascii, shown: ascii, cut: ascii !== text.replace(/\s+/g, ' ') };
    if (format === 'gs1') {
      if (!ascii) return { code: '' };
      const r = gs1Fields(ascii);
      return { ...r, cut: r.cut || ascii !== text.replace(/\s+/g, ' ') };
    }
    if (format === 'code39') {
      const up = text.toUpperCase();
      const code = up.replace(/[^0-9A-Z\-. $/+%]/g, '').trim();
      return { code, shown: code, cut: code !== up };
    }
    if (!digits) return { code: '' };
    const r = format === 'upce' ? upceNumber(digits) : fixedNumber(digits, { itf14: 14, ean13: 13, ean8: 8, upca: 12 }[format]);
    return { ...r, cut: r.cut || lost };
  }

  // The first GS1 field with a wrong length or date, in words. Only the common fields are known
  function gs1Problem(text) {
    for (const [, id, raw] of text.matchAll(/\((\d{2,4})\)([^(]*)/g)) {
      const value = raw.trim();
      const digits = /^1[1-35-7]$/.test(id) || /^3[1-6]\d\d$/.test(id) ? 6 : id === '20' ? 2 : /^41[0-7]$/.test(id) ? 13 : 0;
      const date = /^1[1-35-7]$/.test(id);
      if (digits && !(/^\d+$/.test(value) && value.length === digits)) return `(${id}) takes ${digits} digits${date ? ': YYMMDD' : ''}`;
      if (date && !/^\d\d(0[1-9]|1[0-2])([0-2]\d|3[01])$/.test(value)) return `(${id}) takes a date: YYMMDD`;
      if (/^(10|21)$/.test(id) && value.length > 20) return `(${id}) takes up to 20 characters`;
    }
    return '';
  }

  // Hair spaces around the slash
  const countText = (used, max) => `${used}\u200a/\u200a${max}`;

  // The line under the barcode field: what the format takes, or what exactly is in the code
  function showBarNote() {
    const format = cfg.bformat;
    const { max, hint } = BFORMATS[format];
    const n = cellCount(format);
    let note;
    let count = '';
    let alert = false;
    if (n) {
      note = format === 'upce' ? 'Digits only. First and last are added for you' : 'Digits only. Last is added for you';
      count = countText(digitsInput.value.length, n);
    } else {
      const text = barEl.value.trim();
      const fit = text ? fitBarcode(text, format) : null;
      const problem = format === 'gs1' && gs1Problem(text);
      if (problem) [note, alert] = [problem, true];
      else if (fit && fit.cut) [note, alert] = [`Only this part fits: ${fit.shown}`, true];
      else if (fit && fit.shown !== text) note = `In the code: ${fit.shown}`;
      else note = hint;
      // GS1-128 counts what goes into the code: field codes and data, without the brackets
      const used = format === 'gs1' && text ? gs1Fields(text).code.replaceAll(FNC1, '').length : text.length;
      count = countText(used, max);
    }
    barNoteTextEl.textContent = note;
    barCountEl.textContent = count;
    barNoteEl.classList.toggle('cut', alert);
  }

  // Under the QR field: what it takes and the count in bytes, as the code holds them (a letter beyond Latin takes 2 or more)
  function showQRNote() {
    barNoteTextEl.textContent = 'Letters, digits and any symbols';
    barCountEl.textContent = countText(new TextEncoder().encode(dataEl.value.trim()).length, logo ? QR_MAX_LOGO : QR_MAX);
    barNoteEl.classList.remove('cut');
  }

  // Encode text into bars. Returns segments of '1' (bar) and '0' (space) modules;
  // each segment may carry the digits printed under it.
  function buildBarcode(text) {
    const fmt = BFORMATS[cfg.bformat];
    const { code, shown } = fitBarcode(text, cfg.bformat);
    const out = {};
    try {
      if (!code) throw new Error('empty');
      window.JsBarcode(out, code, { format: fmt.lib });
    } catch (err) {
      const e = new Error(`${fmt.name} can not hold this text`);
      e.plain = true;
      throw e;
    }
    const segs = out.encodings.map((e) => ({ bits: e.data, text: e.text || '' }));
    if (segs.length === 1) segs[0].text = shown;
    return { kind: 'bar', segs, modules: segs.reduce((a, g) => a + g.bits.length, 0) };
  }

  // Layout in modules: quiet zone, bars, optional text line. The picture keeps the chosen
  // proportions; when that leaves the bars too low, it grows and the quiet zone gets wider
  const BAR_MIN_H = 15;

  // `wide` asks for a wider picture: the extra goes to the quiet zone
  function barLayout(m, wide = 0) {
    const [rw, rh] = cfg.aspect.split(':').map(Number);
    const ratio = rw / rh;
    const padV = Math.min(cfg.bmargin, 10);
    const textH = (CAPTIONS[cfg.btext] * 4) / 3;
    const minW = (padV * 2 + BAR_MIN_H + textH) * ratio;
    const quiet = Math.max(cfg.bmargin, Math.ceil((minW - m.modules) / 2));
    const w = Math.max(m.modules + 2 * quiet, wide);
    const h = w / ratio;
    return { quiet: (w - m.modules) / 2, padV, barH: h - padV * 2 - textH, textH, w, h };
  }

  // Bars as rectangles and text items, in pixel units for the given module size
  function barShapes(m, cell, wide) {
    const L = barLayout(m, wide);
    const size = CAPTIONS[cfg.btext];
    const rects = [];
    const texts = [];
    let x = Math.round(L.quiet * cell) / cell;
    m.segs.forEach((g) => {
      let i = 0;
      while (i < g.bits.length) {
        if (g.bits[i] !== '1') { i++; continue; }
        let j = i;
        while (j + 1 < g.bits.length && g.bits[j + 1] === '1') j++;
        rects.push({ x: (x + i) * cell, y: L.padV * cell, w: (j - i + 1) * cell, h: L.barH * cell });
        i = j + 1;
      }
      if (size && g.text) {
        texts.push({
          s: g.text,
          x: (x + g.bits.length / 2) * cell,
          y: (L.padV + L.barH + (size * 13) / 12) * cell,
          w: g.bits.length * cell,
          fit: m.segs.length > 1 && g.text.length > 1, // EAN and UPC digits are fitted to their half
        });
      }
      x += g.bits.length;
    });
    // A long line gets smaller to stay under the bars
    const widest = m.segs.length > 1 ? 0 : textWidth(m.segs[0].text, size) * 1.08;
    return { L, rects, texts, fontSize: size * cell * Math.min(1, m.modules / (widest || 1)) };
  }

  function renderBarSVG(m, p) {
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
    const g = mk('g', { 'shape-rendering': 'crispEdges' });
    rects.forEach((r) => g.appendChild(mk('rect', { x: r.x, y: r.y, width: r.w, height: r.h })));
    const tg = mk('g', { 'font-family': BAR_FONT, 'font-weight': 500, 'font-size': fontSize, 'text-anchor': 'middle' });
    texts.forEach((t) => {
      const el = mk('text', { x: t.x, y: t.y });
      if (t.fit) {
        el.setAttribute('textLength', t.w - 2 * cell);
        el.setAttribute('lengthAdjust', 'spacingAndGlyphs');
      }
      el.textContent = t.s;
      tg.appendChild(el);
    });
    composeSVG(svg, mk, p, W, H, texts.length ? [g, tg] : [g]);
    return svg;
  }

  function renderBarCanvas(m, targetSize, p) {
    // A bar is a whole number of pixels. A long code needs at least a pixel for each module, so it
    // takes the next size when the chosen one is too small
    const { w } = barLayout(m);
    const width = SIZES.find((size) => size >= targetSize && size >= w) || targetSize;
    const cell = Math.max(1, Math.floor(width / w));
    const { L, rects, texts, fontSize } = barShapes(m, cell, width / cell);
    const c = document.createElement('canvas');
    c.width = width;
    c.height = Math.round(L.h * cell);
    composeCanvas(c, p, (ctx) => {
      rects.forEach((r) => ctx.fillRect(r.x, r.y, r.w, Math.round(r.h)));
      ctx.font = `500 ${fontSize}px ${BAR_FONT}`;
      ctx.textAlign = 'center';
      texts.forEach((t) => ctx.fillText(t.s, t.x, t.y, t.fit ? t.w - 2 * cell : undefined));
    });
    return c;
  }

  // One entry point for both kinds of code
  const renderSVG = (m, p) => (m.kind === 'bar' ? renderBarSVG(m, p) : renderQrSVG(m, p));
  const renderCanvas = (m, size, p) => (m.kind === 'bar' ? renderBarCanvas(m, size, p) : renderQrCanvas(m, size, p));

  function canvasBlob(canvas, mime) {
    return new Promise((resolve, reject) => {
      canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('no blob'))), mime, 0.92);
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

  function vectorDrawing(m, p) {
    const paint = { bg: p.bgA > 0 ? p.bg : null, bgA: p.bgA, ink: p.ink, inkA: p.inkA };
    if (m.kind === 'bar') {
      const cell = 4;
      const { L, rects, texts, fontSize } = barShapes(m, cell);
      return {
        w: L.w * cell, h: L.h * cell, ...paint, fontSize, image: null,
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
    return { w: size, h: size, ...paint, fontSize: 0, paths, texts: [], image: box && logoPixels(box) };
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
    let shapes = `${segmentsText(d.paths)}\nf*\n`;
    d.texts.forEach((t) => {
      const width = textWidth(t.s, d.fontSize);
      const k = t.fit ? t.fit / width : 1;
      shapes += `BT /F1 ${num(d.fontSize)} Tf ${num(k)} 0 0 -1 ${num(t.x - (width * k) / 2)} ${num(t.y)} Tm ${psString(t.s)} Tj ET\n`;
    });
    if (d.bg) page += `q /Bg gs ${rgb(d.bg)} rg 0 0 ${W} ${H} re f Q\n`;
    if (d.inkA > 0) page += `q /Ink gs ${rgb(d.ink)} rg\n${shapes}Q\n`;
    const img = d.image;
    if (img) page += `q ${num(img.w)} 0 0 ${num(-img.h)} ${num(img.x)} ${num(img.y + img.h)} cm /Im1 Do Q\n`;

    // A see-through pattern is cut out of the background with a soft mask
    const holes = d.bg && d.inkA < 1 ? (d.image ? 8 : 6) : 0;
    const states = `/Bg << /ca ${num(d.bgA)}${holes ? ` /SMask << /S /Luminosity /G ${holes} 0 R >>` : ''} >> /Ink << /ca ${num(d.inkA)} >>`;

    const objects = [];
    const add = (dict, data) => objects.push({ dict, data });
    const addStream = async (dict, raw) => {
      const packed = await deflate(raw);
      add(`${dict}${packed ? ' /Filter /FlateDecode' : ''}`, packed || raw);
    };
    add('/Type /Catalog /Pages 2 0 R');
    add('/Type /Pages /Kids [3 0 R] /Count 1');
    add(`/Type /Page /Parent 2 0 R /MediaBox [0 0 ${W} ${H}] /Contents 4 0 R /Resources << /ExtGState << ${states} >> /Font << /F1 5 0 R >>${img ? ' /XObject << /Im1 6 0 R >>' : ''} >>`);
    await addStream('', bytesOf(page));
    add('/Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding');
    if (img) {
      const base = `/Type /XObject /Subtype /Image /Width ${img.pw} /Height ${img.ph} /BitsPerComponent 8`;
      await addStream(`${base} /ColorSpace /DeviceRGB /SMask 7 0 R`, img.color);
      await addStream(`${base} /ColorSpace /DeviceGray`, img.alpha);
    }
    if (holes) {
      await addStream(
        `/Type /XObject /Subtype /Form /BBox [0 0 ${W} ${H}] /Group << /S /Transparency /CS /DeviceGray >> /Resources << /Font << /F1 5 0 R >> >>`,
        bytesOf(`1 g 0 0 ${W} ${H} re f 0 g\n${shapes}`)
      );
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
  const stageEl = $('.stage');
  const screenEl = $('.screen');

  function showCode(svg, ink) {
    screenEl.classList.remove('stale');
    screenEl.classList.toggle('empty', !svg);
    screenEl.classList.toggle('has-bg', !!svg && cfg.bgAlpha > 0); // turns the small light off
    if (!svg) {
      previewQREl.replaceChildren();
      return;
    }
    ink.setAttribute('aria-hidden', 'true');
    svg.classList.add('lit');
    ink.classList.add('ink');
    // The background goes over the edge, there it is blurred by the mask in styles.css
    for (const bg of [svg, ink].map((el) => el.querySelector(':scope > rect:first-child'))) {
      if (!bg) continue;
      for (const [k, v] of Object.entries({ x: '-20%', y: '-20%', width: '140%', height: '140%' })) bg.setAttribute(k, v);
    }
    previewQREl.replaceChildren(svg, ink);
  }

  // ---------- Life of the projector ----------
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)');
  const rand = (min, max) => min + Math.random() * (max - min);

  // All the numbers of the motion. Pairs are random limits, times are in ms,
  // brightness is a part of the normal one
  const motion = {
    idle: { dark: [0.9, 1], darkMs: [20, 40], gapMs: [20, 40], pauseMs: [0, 0], series: 10 },
    change: { dark: [0.5, 0.7], bright: [0.8, 1], darkMs: [40, 80], gapMs: [20, 100], series: [1, 3], drawMs: 150 },
    dust: { count: 25, speed: 0.2, moveX: 50, moveY: 100, size: 0.7, sizeVar: 1, opacity: 0.5, opacityVar: 0.3, blur: 1, blurVar: 0.8 },
  };

  // The light and the dust move only while the scene can be seen
  let live = false;

  // Idle: short bursts of small dips of the whole light, always in steps
  let dips = 0;
  let idleTimer = null;
  function idleFlicker() {
    const p = motion.idle;
    let wait = 0;
    if (dips > 0) {
      const dark = dips % 2 === 0;
      stageEl.style.setProperty('--lamp', dark ? rand(...p.dark).toFixed(3) : 1);
      dips--;
      wait = rand(...(!dips ? p.pauseMs : dark ? p.darkMs : p.gapMs));
    } else dips = 2 * Math.ceil(rand(0, p.series));
    idleTimer = setTimeout(idleFlicker, wait);
  }

  // The code is changing: the picture makes a series of harder dips, the new code comes in the middle.
  // A change during the series starts the count again
  let switchTimer = null;
  let switchDips = 0;
  function startSwitching() {
    const p = motion.change;
    if (!live) return;
    const [min, max] = [...p.series].sort((a, b) => a - b);
    switchDips = Math.floor(rand(min, max + 1));
    if (switchTimer) return;
    let dark = false;
    const step = () => {
      if (!dark && switchDips <= 0) {
        switchTimer = null;
        stageEl.style.setProperty('--picture', 1);
        return;
      }
      dark = !dark;
      if (dark) switchDips--;
      stageEl.style.setProperty('--picture', rand(...(dark ? p.dark : p.bright)).toFixed(3));
      switchTimer = setTimeout(step, rand(...(dark ? p.darkMs : p.gapMs)));
    };
    step();
  }

  // Dust: like wiggle in After Effects. Each property follows its own smooth noise from -1 to 1
  function makeNoise(speed) {
    const waves = [1, 1.7, 2.9].map((k) => ({ f: k * speed * rand(0.8, 1.2) * 2 * Math.PI, p: rand(0, 2 * Math.PI), a: 1 / k }));
    const total = waves.reduce((sum, w) => sum + w.a, 0);
    return (t) => waves.reduce((sum, w) => sum + w.a * Math.sin(w.f * t + w.p), 0) / total;
  }

  const dustEl = $('.dust');
  const makeSpeck = (el) => ({
    el,
    opacity: parseFloat(el.style.getPropertyValue('--o')),
    x: makeNoise(0.07),
    y: makeNoise(0.07),
    size: makeNoise(0.12),
    fade: makeNoise(0.15),
    blur: makeNoise(0.1),
  });
  const specks = [...dustEl.children].map(makeSpeck);

  // The first five are in index.html, more get random places
  function countSpecks(count) {
    while (specks.length > count) specks.pop().el.remove();
    while (specks.length < count) {
      const el = document.createElement('i');
      el.style.cssText = `--x: ${rand(20, 300)}; --y: ${rand(0, 230)}; --d: ${rand(1, 3)}; --o: ${rand(0.1, 0.5)}`;
      dustEl.append(el);
      specks.push(makeSpeck(el));
    }
  }

  countSpecks(motion.dust.count);

  let dustFrame = null;
  let dustTime = 0;
  let dustLast = null;

  function moveDust(now) {
    dustFrame = requestAnimationFrame(moveDust);
    if (dustLast !== null && now - dustLast < 30) return; // slow specks need no more than 30 frames
    const p = motion.dust;
    dustTime += (Math.min(100, now - (dustLast ?? now)) / 1000) * p.speed;
    dustLast = now;
    const t = dustTime;
    const unit = dustEl.clientWidth / 320; // 1px of a code 400px wide
    for (const s of specks) {
      s.el.style.transform = `translate(${(s.x(t) * p.moveX * unit).toFixed(2)}px, ${(s.y(t) * p.moveY * unit).toFixed(2)}px) scale(${(p.size * 2 ** (p.sizeVar * s.size(t))).toFixed(3)})`;
      s.el.style.opacity = Math.max(0, Math.min(1, s.opacity * p.opacity * (1 + p.opacityVar * s.fade(t)))).toFixed(3);
      // Blur is the costly part: it is drawn again only after a step that can be seen
      const blur = Math.max(0, p.blur * (1 + p.blurVar * s.blur(t)) * unit).toFixed(1);
      if (blur !== s.blurred) s.el.style.filter = `blur(${s.blurred = blur}px)`;
    }
  }

  let onScreen = false;
  function updateLive() {
    const on = onScreen && !document.hidden && !reducedMotion.matches;
    if (on === live) return;
    live = on;
    if (on) {
      idleFlicker();
      dustFrame = requestAnimationFrame(moveDust);
      return;
    }
    clearTimeout(idleTimer);
    dips = 0;
    stageEl.style.setProperty('--lamp', 1);
    cancelAnimationFrame(dustFrame);
    dustLast = null;
  }
  new IntersectionObserver((entries) => {
    onScreen = entries[entries.length - 1].isIntersecting;
    updateLive();
  }).observe(stageEl);
  document.addEventListener('visibilitychange', updateLive);
  reducedMotion.addEventListener('change', updateLive);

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

  // A new format or size changes only the file, the picture stays still
  function generateQR(redraw = true) {
    const id = ++job;
    const text = contentText();
    const rows = mainEl.querySelectorAll('.row');
    // Until the new file is made the buttons do nothing, but look the same
    ready = false;
    if (started) saveSettings();
    updateLink();
    if (cfg.mode === 'bar') showBarNote();
    else showQRNote();

    if (!text) {
      lastQR = null;
      hideTag(contentTag);
      checkColors(false);
      setActionsEnabled(false);
      clearTimeout(generateTimeout);
      showCode(null);
      // The barcode format can be picked before there is a text
      rows.forEach((row) => dim(row, !row.contains(contentTag) && row.id !== 'bformatRow'));
      dim(dlSplit, true);
      return;
    }

    rows.forEach((row) => dim(row, false));
    dim(dlSplit, false);

    const colorsFine = checkColors();

    if (typeof (cfg.mode === 'bar' ? window.JsBarcode : window.qrcode) !== 'function') {
      showTag(contentTag, 'Error: reload the page'); // the library did not load
      clearTimeout(generateTimeout);
      setActionsEnabled(false);
      return;
    }

    clearTimeout(generateTimeout);
    setActionsEnabled(colorsFine);
    if (redraw) startSwitching();
    generateTimeout = setTimeout(async () => {
      revoke();

      let qr;
      try {
        qr = cfg.mode === 'bar' ? buildBarcode(text) : buildQR(text, !!logo);
      } catch (err) {
        // Keep the last valid preview, but dim it and block export
        lastQR = null;
        setActionsEnabled(false);
        showTag(contentTag, err && err.plain ? err.message : 'Symbols limit reached');
        screenEl.classList.add('stale');
        return;
      }
      if (!tagTimers.has(contentTag)) hideTag(contentTag); // one with a timer goes by itself
      lastQR = qr;

      // The preview shows the colors as they are picked, whatever the file format can do
      const seen = paintFor('png');
      // The dark layer needs no white background: it would cover the wall in some blend modes
      showCode(renderSVG(qr, seen), renderSVG(qr, seen.bg === '#FFFFFF' ? { ...seen, bgA: 0 } : seen));

      const paint = paintFor(cfg.ftype);
      if (!colorsFine) return;

      const fmt = cfg.ftype;
      let blob;
      try {
        if (fmt === 'svg') blob = new Blob([new XMLSerializer().serializeToString(renderSVG(qr, paint))], { type: 'image/svg+xml' });
        else if (VECTOR.includes(fmt)) blob = await (fmt === 'pdf' ? toPDF : toEPS)(vectorDrawing(qr, paint));
        else blob = await canvasBlob(renderCanvas(qr, cfg.resolution, paint), fmt === 'jpg' ? 'image/jpeg' : 'image/png');
      } catch (err) {
        if (id !== job) return;
        setActionsEnabled(false);
        flash('The file could not be made');
        return;
      }
      if (id !== job) return;
      lastUrl = URL.createObjectURL(blob);
      lastFmt = fmt;
      ready = true;
    }, motion.change.drawMs);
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
    if (!ready) return;
    const a = document.createElement('a');
    a.href = lastUrl;
    a.download = `${fileSlug(contentText())}.${lastFmt}`;
    document.body.appendChild(a);
    a.click();
    a.remove();
  });

  const canCopyImage = !!(navigator.clipboard && navigator.clipboard.write && window.ClipboardItem);
  if (!canCopyImage) copyBtn.classList.add('hidden');

  copyBtn.addEventListener('click', async () => {
    if (!ready) return;
    const qr = lastQR;
    const size = VECTOR.includes(cfg.ftype) ? 1024 : cfg.resolution;
    const blobPromise = canvasBlob(renderCanvas(qr, size, paintFor('png')), 'image/png');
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

  // The address of the page always holds the code: its text and the settings that differ from the
  // default ones, only those of the current mode and format.
  // k (connect) and t (transparent background) are only read, for older links
  const HASH_KEYS = { d: 'text', s: 'pattern', c: 'qrColor', b: 'bgColor', f: 'ftype', r: 'resolution', m: 'margin', k: 'connect', e: 'markers', t: 'transparent', a: 'mode', g: 'bformat', q: 'bmargin', n: 'btext', h: 'aspect' };
  const MODE_KEYS = { qr: ['s', 'e', 'm'], bar: ['g', 'h', 'n', 'q'] };

  function stateToHash() {
    const p = new URLSearchParams();
    const text = cfg.mode === 'bar' ? carryContent() : qrText;
    if (text) p.set('d', text);
    for (const key of ['a', ...MODE_KEYS[cfg.mode], 'f', ...(VECTOR.includes(cfg.ftype) ? [] : ['r'])]) {
      const name = HASH_KEYS[key];
      if (cfg[name] !== DEFAULTS[name]) p.set(key, cfg[name]);
    }
    for (const [key, { color, alpha }] of [['c', COLORS.qr], ['b', COLORS.bg]]) {
      if (cfg[color] === DEFAULTS[color] && cfg[alpha] === DEFAULTS[alpha]) continue;
      p.set(key, cfg[color].slice(1) + (cfg[alpha] < 1 ? alphaHex(cfg[alpha]) : ''));
    }
    return p.toString();
  }

  // What the link leaves out is default; the other mode keeps the settings saved here
  function hashToState(hash) {
    const p = new URLSearchParams(hash.replace(/^#/, ''));
    const raw = {};
    for (const key in HASH_KEYS) if (p.has(key)) raw[HASH_KEYS[key]] = p.get(key);
    if (!Object.keys(raw).length) return null;
    for (const s of Object.values(COLORS)) {
      const color = raw[s.color] && parseHex(raw[s.color]);
      if (color) [raw[s.color], raw[s.alpha]] = [color.hex, color.alpha];
    }
    if (raw.transparent !== undefined) raw.transparent = raw.transparent === '1';
    if (raw.btext === '1' || raw.btext === '0') raw.btext = raw.btext === '1'; // older links
    const given = sanitize(raw);
    const settings = { ...DEFAULTS, ...given };
    const other = MODE_KEYS[settings.mode === 'bar' ? 'qr' : 'bar'];
    for (const key of VECTOR.includes(settings.ftype) ? [...other, 'r'] : other) {
      if (!(HASH_KEYS[key] in given)) delete settings[HASH_KEYS[key]];
    }
    return { text: raw.text || '', settings };
  }

  // With a pause: Safari takes only 100 changes of the address in 30 seconds
  let linkTimer = null;
  function updateLink() {
    clearTimeout(linkTimer);
    linkTimer = setTimeout(() => {
      const hash = stateToHash();
      try {
        history.replaceState(null, '', hash ? `#${hash}` : location.pathname + location.search);
      } catch (e) { /* the address stays as it was */ }
    }, 400);
  }
  // Another link pasted into the same tab
  window.addEventListener('hashchange', () => location.reload());

  // ---------- Persistence ----------
  const LS_SETTINGS = 'qrm.settings';
  const LS_QR_TEXT = 'qrm.qrText';
  let started = false; // opening a link alone does not replace what is saved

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

  // Every change goes through generateQR(), and it calls this
  function saveSettings() {
    lsSet(LS_SETTINGS, snapshot());
    lsSet(LS_QR_TEXT, qrText);
  }

  // ---------- Init ----------
  Object.assign(cfg, sanitize(lsGet(LS_SETTINGS, {})));
  // Saved texts are checked like typed ones: a format takes only what it can hold
  const savedTexts = lsGet(LS_BAR_TEXTS, {});
  for (const format in BFORMATS) {
    const t = savedTexts && savedTexts[format];
    if (typeof t !== 'string' || !t) continue;
    barTexts[format] = isNumber(format) ? t.replace(/[^\d ]/g, '').slice(0, BFORMATS[format].max) : limitContent(t, format);
  }
  const savedText = lsGet(LS_QR_TEXT, '');
  if (typeof savedText === 'string') qrText = limitContent(savedText, null);
  const fromHash = hashToState(location.hash);
  if (fromHash) {
    Object.assign(cfg, fromHash.settings);
    if (cfg.mode === 'qr') qrText = limitContent(fromHash.text, null);
    else barTexts[cfg.bformat] = limitContent(fromHash.text, cfg.bformat);
  }
  dataEl.value = qrText;
  syncUI();
  updateLogoUI();
  generateQR();
  started = true;
  // Ready to type; on a touch screen this would open the keyboard
  if (!contentText() && matchMedia('(hover: hover)').matches) {
    const first = cfg.mode === 'qr' ? dataEl : cellCount(cfg.bformat) ? digitsInput : barEl;
    first.focus({ preventScroll: true });
  }
})();
