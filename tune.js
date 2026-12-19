// Panel for tuning the projector scene live. Layers are CSS variables of .stage, the motion is
// window.projector.motion from script.js. Only changed values are kept, in localStorage.
(() => {
  'use strict';

  const KEY = 'qr-projector-tune';
  const { motion, stage, playChange, restartIdle } = window.projector;
  const BLENDS = ['normal', 'screen', 'overlay', 'soft-light', 'hard-light', 'color-dodge', 'lighten', 'plus-lighter',
    'multiply', 'darken', 'color-burn', 'difference', 'exclusion', 'hue', 'saturation', 'color', 'luminosity'];

  // Kinds of rows. A path with "--" is a CSS variable, others lead into motion
  const num = (path, label, min, max, step) => ({ path, label, min, max, step });
  const pair = (path, label, min, max, step) => [num(`${path}.0`, `${label}: от`, min, max, step), num(`${path}.1`, `${label}: до`, min, max, step)];
  const blend = (path) => ({ path, label: 'Наложение', options: BLENDS });
  const on = (path, label) => ({ path, label, toggle: true });
  const title = (text) => ({ title: text });

  const SECTIONS = [
    ['Мерцание в покое', [
      on('idle.on', 'Включено'),
      ...pair('idle.dark', 'Яркость в провале', 0, 1, 0.01),
      ...pair('idle.darkMs', 'Длина провала, мс', 10, 500, 5),
      ...pair('idle.gapMs', 'Между провалами, мс', 10, 1000, 10),
      ...pair('idle.pauseMs', 'Пауза между сериями, мс', 0, 10000, 100),
      num('idle.series', 'Провалов в серии, до', 1, 20, 1),
    ]],
    ['Мерцание при смене кода', [
      on('change.on', 'Включено'),
      ...pair('change.dark', 'Тёмный кадр', 0, 1, 0.01),
      ...pair('change.bright', 'Светлый кадр', 0, 1.5, 0.01),
      ...pair('change.darkMs', 'Длина провала, мс', 10, 400, 5),
      ...pair('change.gapMs', 'Между провалами, мс', 10, 400, 5),
      ...pair('change.series', 'Провалов в серии', 1, 20, 1),
      num('change.drawMs', 'До нового кода, мс', 100, 2000, 50),
    ], 'Проиграть'],
    ['Слои света', [
      title('Затемнение комнаты'),
      num('--dusk', 'Прозрачность', 0, 1, 0.01),
      title('Луч снизу (Glow)'),
      on('--beam-display', 'Видно'),
      num('--beam-opacity', 'Прозрачность', 0, 1, 0.01),
      num('--beam-width', 'Ширина', 0.2, 2.5, 0.05),
      num('--beam-blur-top', 'Размытие у кода', 0, 120, 1),
      num('--beam-blur-bottom', 'Размытие внизу', 0, 60, 0.5),
      blend('--beam-blend'),
      title('Луч снизу, копия'),
      on('--beam-2-display', 'Видно'),
      num('--beam-2-opacity', 'Прозрачность', 0, 1, 0.01),
      blend('--beam-2-blend'),
      ...[2, 1].flatMap((n) => [
        title(`Свечение ${n} (Light ${n})`),
        on(`--light-${n}-display`, 'Видно'),
        num(`--light-${n}-opacity`, 'Прозрачность', 0, 1, 0.01),
        num(`--light-${n}-size`, 'Размер', 0.2, 2.5, 0.05),
        num(`--light-${n}-blur`, 'Размытие', 0, 200, 1),
        blend(`--light-${n}-blend`),
      ]),
    ]],
    ['Слои экрана', [
      title('Подложка (Base)'),
      on('--base-display', 'Видно'),
      num('--base-opacity', 'Прозрачность', 0, 1, 0.01),
      num('--empty-opacity', 'Прозрачность без кода', 0, 1, 0.01),
      num('--base-blur', 'Размытие', 0, 30, 0.5),
      blend('--base-blend'),
      title('Код целиком'),
      num('--code-opacity', 'Прозрачность', 0, 1, 0.01),
      num('--code-pad', 'Отступ от краёв', 0, 120, 1),
      num('--code-edge', 'Размытие края', 0, 30, 0.5),
      num('--code-blur', 'Размытие всего', 0, 10, 0.1),
      title('Код, светлый слой'),
      on('--lit-display', 'Видно'),
      num('--lit-opacity', 'Прозрачность', 0, 1, 0.01),
      blend('--lit-blend'),
      title('Код, тёмный слой'),
      on('--ink-display', 'Видно'),
      num('--ink-opacity', 'Прозрачность', 0, 1, 0.01),
      blend('--ink-blend'),
    ]],
    ['Пыль', [
      on('dust.on', 'Включена'),
      num('dust.count', 'Частиц', 0, 80, 1),
      num('dust.speed', 'Скорость', 0, 8, 0.1),
      num('dust.moveX', 'Размах вбок', 0, 300, 5),
      num('dust.moveY', 'Размах вверх и вниз', 0, 300, 5),
      num('dust.size', 'Размер', 0.2, 6, 0.1),
      num('dust.sizeVar', 'Разброс размера', 0, 3, 0.1),
      num('dust.opacity', 'Яркость', 0, 5, 0.1),
      num('dust.opacityVar', 'Разброс яркости', 0, 1, 0.05),
      num('dust.blur', 'Размытие', 0, 10, 0.1),
      num('dust.blurVar', 'Разброс размытия', 0, 1, 0.05),
    ]],
  ];

  // ---------- Values ----------
  const isCss = (path) => path.startsWith('--');
  const place = (path) => {
    const keys = path.split('.');
    const last = keys.pop();
    return [keys.reduce((o, k) => o[k], motion), last];
  };

  function read(row) {
    if (isCss(row.path)) {
      const v = getComputedStyle(stage).getPropertyValue(row.path).trim();
      return row.toggle ? v !== 'none' : row.options ? v : parseFloat(v);
    }
    const [o, k] = place(row.path);
    return o[k];
  }

  function write(row, value) {
    if (!isCss(row.path)) {
      const [o, k] = place(row.path);
      o[k] = value;
      if (row.path.startsWith('idle.')) restartIdle();
    } else if (value === row.initial) stage.style.removeProperty(row.path);
    else stage.style.setProperty(row.path, row.toggle ? (value ? 'block' : 'none') : value);
  }

  const fits = (row, v) => (row.toggle ? typeof v === 'boolean' : row.options ? row.options.includes(v) : Number.isFinite(v));

  const rows = SECTIONS.flatMap(([, list]) => list).filter((row) => row.path);
  let saved = {};
  try {
    saved = JSON.parse(localStorage.getItem(KEY)) || {};
  } catch (e) { /* no storage or broken data */ }
  for (const row of rows) {
    row.initial = read(row);
    if (fits(row, saved[row.path])) write(row, saved[row.path]);
  }

  const changed = () => Object.fromEntries(rows.filter((r) => read(r) !== r.initial).map((r) => [r.path, read(r)]));

  function save() {
    const values = changed();
    try {
      localStorage.setItem(KEY, JSON.stringify(values));
    } catch (e) { /* private mode */ }
    const count = Object.keys(values).length;
    copyBtn.disabled = resetBtn.disabled = !count;
    copyBtn.textContent = count ? `Скопировать (${count})` : 'Скопировать';
  }

  // ---------- Panel ----------
  const el = (tag, props = {}, ...children) => {
    const node = Object.assign(document.createElement(tag), props);
    node.append(...children);
    return node;
  };

  document.head.append(el('style', { textContent: `
    .tune-open { position: fixed; right: 16px; bottom: 16px; z-index: 20; height: 40px; padding: 0 16px; border: 0;
      background: #252525; color: #fff; font-size: 14px; font-weight: 500; }
    .tune { position: fixed; left: 16px; top: 16px; z-index: 21; width: 360px; max-width: calc(100vw - 32px);
      max-height: calc(100vh - 32px); display: flex; flex-direction: column; background: #1b1b1c; color: #fff;
      font-size: 13px; box-shadow: 0 8px 40px rgba(0, 0, 0, .6); }
    .tune[hidden] { display: none; }
    .tune button { border: 0; background: #333; color: #fff; padding: 8px 12px; }
    .tune button:disabled { opacity: .35; }
    .tune button:not(:disabled):hover, .tune-open:hover { outline: 2px solid #999; outline-offset: 2px; }
    .tune header { display: flex; align-items: center; justify-content: space-between; padding: 8px 8px 8px 16px;
      font-weight: 600; cursor: move; touch-action: none; user-select: none; -webkit-user-select: none; }
    .tune-body { overflow-y: auto; flex: 1; min-height: 0; }
    .tune footer { display: flex; gap: 8px; padding: 12px 16px; border-top: 1px solid #333; }
    .tune summary { padding: 12px 16px; font-size: 14px; font-weight: 600; cursor: pointer; border-top: 1px solid #333; }
    .tune-list { padding: 0 16px 16px; display: grid; gap: 8px; }
    .tune h3 { margin: 10px 0 0; font-size: 13px; font-weight: 600; color: #999; }
    .tune label { display: grid; grid-template-columns: 132px 1fr 60px; gap: 8px; align-items: center; min-height: 24px; }
    .tune label.is-changed > span { color: #d9ff82; }
    .tune input[type=range] { width: 100%; min-width: 0; margin: 0; accent-color: #fff; }
    .tune input[type=number], .tune select { width: 100%; min-width: 0; border: 0; padding: 4px 6px; background: #2b2b2c; color: #fff; }
    .tune select { grid-column: 2 / 4; }
    .tune input[type=checkbox] { width: 18px; height: 18px; margin: 0; accent-color: #fff; }
  ` }));

  function build(row) {
    if (row.title) return el('h3', { textContent: row.title });
    const label = el('label', {}, el('span', { textContent: row.label }));
    const inputs = row.toggle ? [el('input', { type: 'checkbox' })]
      : row.options ? [el('select', {}, ...row.options.map((o) => el('option', { value: o, textContent: o })))]
        : ['range', 'number'].map((type) => el('input', { type, min: row.min, max: row.max, step: row.step }));
    label.append(...inputs);
    row.show = (skip) => {
      const value = read(row);
      for (const input of inputs) {
        if (input === skip) continue;
        if (row.toggle) input.checked = value;
        else input.value = value;
      }
      label.classList.toggle('is-changed', value !== row.initial);
    };
    for (const input of inputs) {
      input.addEventListener('input', () => {
        const value = row.toggle ? input.checked : row.options ? input.value : parseFloat(input.value);
        if (!fits(row, value)) return;
        write(row, row.min === undefined ? value : Math.min(row.max, Math.max(row.min, value)));
        row.show(input);
        save();
      });
      input.addEventListener('change', () => row.show());
    }
    row.show();
    return label;
  }

  const body = el('div', { className: 'tune-body' });
  SECTIONS.forEach(([name, list, play], i) => {
    const box = el('div', { className: 'tune-list' }, ...list.map(build));
    if (play) box.append(el('button', { type: 'button', textContent: play, onclick: () => playChange() }));
    body.append(el('details', { open: i === 0 }, el('summary', { textContent: name }), box));
  });
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) {
    body.prepend(el('p', { textContent: 'В системе включено «Уменьшение движения»: мерцание и пыль стоят.', style: 'padding: 0 16px 12px' }));
  }

  const copyBtn = el('button', { type: 'button' });
  const resetBtn = el('button', { type: 'button', textContent: 'Сбросить всё' });
  const closeBtn = el('button', { type: 'button', textContent: 'Закрыть' });
  const head = el('header', {}, el('span', { textContent: 'Проектор' }), closeBtn);
  const panel = el('section', { className: 'tune', hidden: true }, head, body, el('footer', {}, copyBtn, resetBtn));
  panel.setAttribute('aria-label', 'Настройки проектора');
  const openBtn = el('button', { type: 'button', className: 'tune-open', textContent: 'Настроить проектор' });
  document.body.append(openBtn, panel);

  const toggle = (open) => {
    panel.hidden = !open;
    openBtn.setAttribute('aria-expanded', open);
  };
  openBtn.addEventListener('click', () => toggle(panel.hidden));
  closeBtn.addEventListener('click', () => toggle(false));
  panel.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') toggle(false);
  });
  toggle(false);

  resetBtn.addEventListener('click', () => {
    for (const row of rows) {
      write(row, row.initial);
      row.show();
    }
    save();
  });

  copyBtn.addEventListener('click', async () => {
    const text = JSON.stringify(changed(), null, 2);
    let done = true;
    try {
      await navigator.clipboard.writeText(text);
    } catch (e) {
      const area = el('textarea', { value: text });
      panel.append(area);
      area.select();
      done = document.execCommand('copy');
      area.remove();
    }
    copyBtn.textContent = done ? 'Скопировано' : 'Не вышло';
    setTimeout(save, 1500);
  });

  // Drag by the header
  head.addEventListener('pointerdown', (e) => {
    if (e.target === closeBtn) return;
    const box = panel.getBoundingClientRect();
    const move = (m) => {
      panel.style.left = `${Math.max(0, Math.min(innerWidth - box.width, box.left + m.clientX - e.clientX))}px`;
      panel.style.top = `${Math.max(0, Math.min(innerHeight - 60, box.top + m.clientY - e.clientY))}px`;
    };
    head.setPointerCapture(e.pointerId);
    head.addEventListener('pointermove', move);
    head.addEventListener('lostpointercapture', () => head.removeEventListener('pointermove', move), { once: true });
  });

  save();
})();
